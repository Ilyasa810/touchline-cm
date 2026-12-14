import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Columns3,
  MoreVertical,
  X,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import { MODULE_GROUP_ACCENTS, type ModuleGroupId } from '../../types/navigation';
import type { ClubHeroPattern, ClubIdentity } from '../../types';
import { useT } from '../../context/LanguageContext';

export type CategoryTone =
  | 'club'
  | 'squad'
  | 'facilities'
  | 'objectives'
  | 'events'
  | 'world-tour'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral';

export const CATEGORY_TONE_VARS: Record<
  CategoryTone,
  { color: string; soft: string; border: string; text: string }
> = {
  squad: {
    color: 'var(--club-primary)',
    soft: 'var(--club-primary-soft)',
    border: 'var(--club-primary-border)',
    text: 'var(--club-accent-text)',
  },
  club: {
    color: 'var(--cat-club)',
    soft: 'var(--cat-club-soft)',
    border: 'var(--cat-club-border)',
    text: 'var(--cat-club-text)',
  },
  facilities: {
    color: 'var(--cat-facilities)',
    soft: 'var(--cat-facilities-soft)',
    border: 'var(--cat-facilities-border)',
    text: 'var(--cat-facilities-text)',
  },
  objectives: {
    color: 'var(--cat-objectives)',
    soft: 'var(--cat-objectives-soft)',
    border: 'var(--cat-objectives-border)',
    text: 'var(--cat-objectives-text)',
  },
  events: {
    color: 'var(--cat-events)',
    soft: 'var(--cat-events-soft)',
    border: 'var(--cat-events-border)',
    text: 'var(--cat-events-text)',
  },
  'world-tour': {
    color: 'var(--cat-world-tour)',
    soft: 'var(--cat-world-tour-soft)',
    border: 'var(--cat-world-tour-border)',
    text: 'var(--cat-world-tour-text)',
  },
  success: {
    color: 'var(--cat-success)',
    soft: 'var(--cat-success-soft)',
    border: 'var(--cat-success-border)',
    text: 'var(--cat-success-text)',
  },
  warning: {
    color: 'var(--cat-warning)',
    soft: 'var(--cat-warning-soft)',
    border: 'var(--cat-warning-border)',
    text: 'var(--cat-warning-text)',
  },
  danger: {
    color: 'var(--cat-danger)',
    soft: 'var(--cat-danger-soft)',
    border: 'var(--cat-danger-border)',
    text: 'var(--cat-danger-text)',
  },
  info: {
    color: 'var(--cat-info)',
    soft: 'var(--cat-info-soft)',
    border: 'var(--cat-info-border)',
    text: 'var(--cat-info-text)',
  },
  neutral: {
    color: 'var(--app-border-strong)',
    soft: 'var(--bg-level-3)',
    border: 'var(--app-border)',
    text: 'var(--app-text-secondary)',
  },
};

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    onChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

export const APP_CARD_CLS =
  'bg-[var(--bg-level-2)] border border-[var(--app-border)] rounded-[var(--r2)] shadow-[var(--shadow-md)] transition-[border-color,box-shadow] duration-[var(--dur-fast)]';

export const APP_CARD_INTERACTIVE_CLS =
  'bg-[var(--bg-level-2)] border border-[var(--app-border)] rounded-[var(--r2)] shadow-[var(--shadow-md)] ds-interactive';

export const APP_INPUT_CLS =
  'w-full min-h-[44px] sm:min-h-[40px] bg-[var(--bg-level-3)] border border-[var(--app-border)] rounded-[var(--r)] px-[var(--space-12)] py-[var(--space-8)] text-[length:var(--fs-sm)] text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--club-primary)] focus-visible:outline-offset-2 focus:border-[var(--club-primary)] transition-colors duration-[var(--dur-fast)]';

export const APP_SELECT_CLS =
  'min-h-[44px] sm:min-h-[40px] bg-[var(--bg-level-3)] border border-[var(--app-border)] rounded-[var(--r)] px-[var(--space-12)] py-[var(--space-8)] text-[length:var(--fs-sm)] text-[var(--app-text)] focus-visible:outline-2 focus-visible:outline-[var(--club-primary)] focus-visible:outline-offset-2 focus:border-[var(--club-primary)] transition-colors duration-[var(--dur-fast)] cursor-pointer';

export const APP_TEXTAREA_CLS =
  'w-full bg-[var(--bg-level-3)] border border-[var(--app-border)] rounded-[var(--r)] px-[var(--space-12)] py-[var(--space-12)] text-[length:var(--fs-sm)] text-[var(--app-text)] placeholder:text-[var(--app-text-muted)] focus-visible:outline-2 focus-visible:outline-[var(--club-primary)] focus-visible:outline-offset-2 focus:border-[var(--club-primary)] transition-colors duration-[var(--dur-fast)]';

type ButtonVariant = 'primary' | 'neutral' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface AppButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Disable 4px lift when button sits inside a tight segmented control */
  interactiveLift?: boolean;
}

interface RippleSpec {
  id: number;
  x: number;
  y: number;
  size: number;
}

export const AppButton: React.FC<AppButtonProps> = ({
  variant = 'neutral',
  size = 'md',
  interactiveLift = true,
  className = '',
  children,
  onClick,
  disabled,
  ...props
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [ripples, setRipples] = useState<RippleSpec[]>([]);
  const nextRippleId = useRef(1);

  const sizeCls =
    size === 'sm'
      ? 'min-h-[44px] sm:min-h-[36px] px-[var(--space-12)] py-[var(--space-4)] text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] rounded-[var(--r)]'
      : size === 'lg'
      ? 'min-h-[48px] px-[var(--space-24)] py-[var(--space-12)] text-[length:var(--fs-sm)] font-bold rounded-[var(--r)]'
      : 'min-h-[44px] sm:min-h-[40px] px-[var(--space-16)] py-[var(--space-8)] text-[length:var(--fs-sm)] rounded-[var(--r)]';

  const neutralSurface =
    'bg-[var(--bg-level-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] hover:border-[var(--app-border-strong)] text-[var(--app-text)] font-semibold disabled:opacity-50';

  const variantCls: Record<ButtonVariant, string> = {
    primary:
      'bg-gradient-to-br from-[var(--club-primary)] to-[var(--club-primary-hover)] text-[var(--club-primary-fg)] font-bold shadow-[var(--shadow-sm)] border border-transparent disabled:opacity-50',
    neutral: neutralSurface,
    secondary:
      'bg-[var(--club-secondary)] hover:bg-[var(--club-secondary-hover)] text-[var(--club-secondary-fg)] font-bold shadow-[var(--shadow-sm)] border border-transparent disabled:opacity-50',
    outline: neutralSurface,
    ghost:
      'bg-transparent hover:bg-[var(--bg-level-3)] border border-transparent text-[var(--app-text-secondary)] hover:text-[var(--app-text)] font-medium disabled:opacity-50',
    danger:
      'bg-[var(--cat-danger)] hover:brightness-110 text-white font-bold shadow-[var(--shadow-sm)] border border-transparent disabled:opacity-50',
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!disabled && !prefersReducedMotion) {
      const rect = e.currentTarget.getBoundingClientRect();
      const diameter = Math.max(rect.width, rect.height, 36);
      const x = e.clientX > 0 ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY > 0 ? e.clientY - rect.top : rect.height / 2;
      const id = nextRippleId.current++;
      setRipples((prev) => [...prev.slice(-2), { id, x, y, size: diameter }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 540);
    }
    onClick?.(e);
  };

  return (
    <button
      {...props}
      disabled={disabled}
      onClick={handleClick}
      className={`relative overflow-hidden inline-flex items-center justify-center gap-[var(--space-8)] ${
        interactiveLift
          ? 'ds-interactive'
          : 'transition-colors duration-[var(--dur-fast)] focus-visible:outline-2 focus-visible:outline-[var(--club-primary)] focus-visible:outline-offset-2'
      } disabled:hover:translate-y-0 disabled:active:scale-100 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap ${sizeCls} ${variantCls[variant]} ${className}`}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          className="app-ripple"
          style={{
            left: `${r.x}px`,
            top: `${r.y}px`,
            width: `${r.size}px`,
            height: `${r.size}px`,
          }}
        />
      ))}
      {children}
    </button>
  );
};

export const Button = AppButton;

/**
 * Animated Number Count-Up (preserves tabular-nums & honors prefers-reduced-motion)
 */
interface AnimatedNumberProps {
  value: number;
  durationMs?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  format?: (val: number) => string;
  className?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  durationMs = 1200,
  decimals = 0,
  prefix = '',
  suffix = '',
  format,
  className = '',
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const prevRef = useRef<number>(safeTarget);
  const mountedRef = useRef<boolean>(false);

  useEffect(() => {
    if (prefersReducedMotion || durationMs <= 0) {
      prevRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return;
    }

    const from = mountedRef.current ? prevRef.current : Math.min(safeTarget, 0);
    mountedRef.current = true;

    if (from === safeTarget) {
      setDisplayValue(safeTarget);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const current = from + (safeTarget - from) * eased;
      setDisplayValue(current);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        prevRef.current = safeTarget;
        setDisplayValue(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      prevRef.current = safeTarget;
    };
  }, [safeTarget, durationMs, prefersReducedMotion]);

  const rounded =
    decimals > 0
      ? Number(displayValue.toFixed(decimals))
      : Math.round(displayValue);

  const text = format
    ? format(rounded)
    : `${prefix}${
        decimals > 0 ? rounded.toFixed(decimals) : rounded.toLocaleString('id-ID')
      }${suffix}`;

  return <span className={`tabular-nums ${className}`}>{text}</span>;
};

/**
 * Animated Progress Bar (GPU scaleX transition from 0 -> target)
 */
type ProgressTone =
  | 'club'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'teal'
  | 'violet';

interface AnimatedProgressBarProps {
  value: number;
  max?: number;
  tone?: ProgressTone;
  heightClass?: string;
  label?: React.ReactNode;
  rightLabel?: React.ReactNode;
  className?: string;
}

export const AnimatedProgressBar: React.FC<AnimatedProgressBarProps> = ({
  value,
  max = 100,
  tone = 'club',
  heightClass = 'h-2.5',
  label,
  rightLabel,
  className = '',
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const [scale, setScale] = useState<number>(prefersReducedMotion ? ratio : 0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setScale(ratio);
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      setScale(ratio);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [ratio, prefersReducedMotion]);

  const barToneCls: Record<ProgressTone, string> = {
    club: 'bg-[var(--club-primary)]',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    danger: 'bg-rose-500',
    info: 'bg-sky-500',
    teal: 'bg-teal-500',
    violet: 'bg-violet-500',
  };

  return (
    <div className={`space-y-1.5 ${className}`}>
      {(label || rightLabel) && (
        <div className="flex items-center justify-between gap-2 text-xs">
          {label && <span className="font-semibold text-[var(--app-text-secondary)] truncate">{label}</span>}
          {rightLabel && <span className="font-bold tabular-nums text-[var(--app-text)] shrink-0">{rightLabel}</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(Math.min(max, Math.max(0, value)))}
        className={`w-full ${heightClass} rounded-full bg-[var(--app-surface-2)] border border-[var(--app-border)]/70 overflow-hidden`}
      >
        <div
          className={`h-full w-full rounded-full origin-left transition-transform duration-700 ease-out ${barToneCls[tone]}`}
          style={{ transform: `scaleX(${scale})` }}
        />
      </div>
    </div>
  );
};

/**
 * Deterministic Player Avatar with Initials & Clean Tint
 */
const AVATAR_TONES = [
  'bg-gradient-to-br from-emerald-500/30 via-emerald-500/15 to-teal-500/25 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  'bg-gradient-to-br from-sky-500/30 via-sky-500/15 to-blue-500/25 text-sky-700 dark:text-sky-300 border-sky-500/35',
  'bg-gradient-to-br from-violet-500/30 via-violet-500/15 to-purple-500/25 text-violet-700 dark:text-violet-300 border-violet-500/35',
  'bg-gradient-to-br from-amber-500/30 via-amber-500/15 to-orange-500/25 text-amber-700 dark:text-amber-300 border-amber-500/35',
  'bg-gradient-to-br from-teal-500/30 via-teal-500/15 to-cyan-500/25 text-teal-700 dark:text-teal-300 border-teal-500/35',
  'bg-gradient-to-br from-rose-500/30 via-rose-500/15 to-pink-500/25 text-rose-700 dark:text-rose-300 border-rose-500/35',
  'bg-gradient-to-br from-indigo-500/30 via-indigo-500/15 to-blue-500/25 text-indigo-700 dark:text-indigo-300 border-indigo-500/35',
];

function getInitials(name: string): string {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'PM';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function getAvatarToneIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_TONES.length;
}

export const PlayerAvatar: React.FC<{
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}> = ({ name, size = 'sm', className = '' }) => {
  const initials = getInitials(name);
  const toneIdx = getAvatarToneIndex(name || 'Player');
  const useClubGradient = toneIdx % 2 === 0;
  const toneCls = AVATAR_TONES[toneIdx];
  const sizeCls =
    size === 'xs'
      ? 'w-6 h-6 text-[10px] rounded-full'
      : size === 'md'
      ? 'w-9 h-9 text-xs rounded-full'
      : size === 'lg'
      ? 'w-11 h-11 text-sm rounded-full'
      : 'w-8 h-8 text-[11px] rounded-full';

  return (
    <span
      aria-hidden="true"
      style={
        useClubGradient
          ? {
              background:
                'linear-gradient(135deg, var(--club-primary-soft), var(--club-secondary-soft))',
              borderColor: 'var(--club-primary-border)',
              color: 'var(--club-accent-text)',
            }
          : undefined
      }
      className={`inline-flex items-center justify-center shrink-0 font-extrabold tracking-tight border select-none ${sizeCls} ${
        useClubGradient ? '' : toneCls
      } ${className}`}
    >
      {initials}
    </span>
  );
};

/**
 * Semantic Status Badge & Interactive Chip
 */
type StatusBadgeTone =
  | 'squad'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'neutral'
  | 'accent'
  | 'club'
  | 'teal'
  | 'violet'
  | 'facilities'
  | 'objectives'
  | 'events'
  | 'world-tour';

function resolveBadgeStyle(tone: StatusBadgeTone): React.CSSProperties {
  switch (tone) {
    case 'accent':
    case 'club':
    case 'squad':
      return {
        backgroundColor: 'var(--club-primary-soft)',
        color: 'var(--club-accent-text)',
        borderColor: 'var(--club-primary-border)',
      };
    case 'success':
    case 'world-tour':
      return {
        backgroundColor: 'var(--cat-success-soft)',
        color: 'var(--cat-success-text)',
        borderColor: 'var(--cat-success-border)',
      };
    case 'warning':
    case 'objectives':
      return {
        backgroundColor: 'var(--cat-warning-soft)',
        color: 'var(--cat-warning-text)',
        borderColor: 'var(--cat-warning-border)',
      };
    case 'danger':
      return {
        backgroundColor: 'var(--cat-danger-soft)',
        color: 'var(--cat-danger-text)',
        borderColor: 'var(--cat-danger-border)',
      };
    case 'info':
      return {
        backgroundColor: 'var(--cat-info-soft)',
        color: 'var(--cat-info-text)',
        borderColor: 'var(--cat-info-border)',
      };
    case 'teal':
    case 'facilities':
      return {
        backgroundColor: 'var(--cat-facilities-soft)',
        color: 'var(--cat-facilities-text)',
        borderColor: 'var(--cat-facilities-border)',
      };
    case 'violet':
    case 'events':
      return {
        backgroundColor: 'var(--cat-events-soft)',
        color: 'var(--cat-events-text)',
        borderColor: 'var(--cat-events-border)',
      };
    case 'neutral':
    default:
      return {
        backgroundColor: 'var(--bg-level-3)',
        color: 'var(--app-text-secondary)',
        borderColor: 'var(--app-border)',
      };
  }
}

export const StatusBadge: React.FC<{
  tone?: StatusBadgeTone;
  icon?: React.ReactNode;
  pulse?: boolean;
  pill?: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({
  tone = 'neutral',
  icon,
  pulse = false,
  pill = false,
  children,
  className = '',
}) => {
  return (
    <span
      style={resolveBadgeStyle(tone)}
      className={`inline-flex items-center gap-[var(--space-4)] px-[var(--space-8)] py-[2px] ${
        pill ? 'rounded-[var(--pill)]' : 'rounded-[var(--r)]'
      } border text-[11px] font-bold leading-tight whitespace-nowrap ${
        pulse ? 'app-badge-pulse' : ''
      } ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};

export const Badge = StatusBadge;

interface ChipProps {
  tone?: StatusBadgeTone;
  icon?: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Chip: React.FC<ChipProps> = ({
  tone = 'neutral',
  icon,
  active = false,
  onClick,
  disabled = false,
  children,
  className = '',
}) => {
  const effectiveTone: StatusBadgeTone = active && tone === 'neutral' ? 'club' : tone;
  const baseCls =
    'inline-flex items-center gap-[var(--space-4)] px-[var(--space-12)] py-[var(--space-4)] rounded-[var(--pill)] border text-[length:var(--fs-xs)] font-semibold leading-tight whitespace-nowrap';

  if (onClick) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-pressed={active}
        style={resolveBadgeStyle(effectiveTone)}
        className={`${baseCls} ds-interactive cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      >
        {icon && <span className="shrink-0">{icon}</span>}
        <span>{children}</span>
      </button>
    );
  }

  return (
    <span style={resolveBadgeStyle(effectiveTone)} className={`${baseCls} ${className}`}>
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};

/**
 * Staggered Card/Row Entrance Wrapper
 */
export const StaggerItem: React.FC<{
  index?: number;
  children: React.ReactNode;
  className?: string;
}> = ({ index = 0, children, className = '' }) => (
  <div
    className={`app-stagger-item ${className}`}
    style={{ '--stagger-index': index } as React.CSSProperties}
  >
    {children}
  </div>
);

interface AppAlertProps {
  tone?: 'info' | 'success' | 'warning' | 'danger';
  icon?: React.ReactNode;
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const AppAlert: React.FC<AppAlertProps> = ({
  tone = 'info',
  icon,
  title,
  children,
  action,
  className = '',
}) => {
  const toneStyle: React.CSSProperties =
    tone === 'success'
      ? {
          backgroundColor: 'var(--cat-success-soft)',
          borderColor: 'var(--cat-success-border)',
          color: 'var(--cat-success-text)',
        }
      : tone === 'warning'
      ? {
          backgroundColor: 'var(--cat-warning-soft)',
          borderColor: 'var(--cat-warning-border)',
          color: 'var(--cat-warning-text)',
        }
      : tone === 'danger'
      ? {
          backgroundColor: 'var(--cat-danger-soft)',
          borderColor: 'var(--cat-danger-border)',
          color: 'var(--cat-danger-text)',
        }
      : {
          backgroundColor: 'var(--club-secondary-soft)',
          borderColor: 'var(--club-secondary-border)',
          color: 'var(--app-text)',
        };

  return (
    <div
      style={toneStyle}
      className={`p-[var(--space-16)] rounded-[var(--r2)] border text-[length:var(--fs-sm)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)] ${className}`}
    >
      <div className="flex items-start gap-[var(--space-12)] min-w-0 flex-1">
        {icon && <div className="shrink-0 mt-0.5">{icon}</div>}
        <div className="min-w-0 flex-1 space-y-[var(--space-4)]">
          {title && (
            <h3 className="font-bold text-[length:var(--fs-sm)] leading-snug text-[var(--app-text)]">
              {title}
            </h3>
          )}
          <div className="text-[length:var(--fs-sm)] leading-relaxed opacity-95 break-words">
            {children}
          </div>
        </div>
      </div>
      {action && <div className="shrink-0 self-start sm:self-center">{action}</div>}
    </div>
  );
};

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  variant?: 'card' | 'inline';
  tone?: 'club' | 'success' | 'neutral';
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  variant = 'card',
  tone = 'club',
  className = '',
}) => {
  const iconColorCls =
    tone === 'success'
      ? 'text-[var(--cat-success-text)]'
      : tone === 'neutral'
      ? 'text-[var(--app-text-muted)]'
      : 'text-[var(--club-accent-text)]';

  if (variant === 'inline') {
    return (
      <div
        className={`rounded-[var(--r)] bg-[var(--bg-level-3)] border border-[var(--app-border)] p-[var(--space-24)] text-center space-y-[var(--space-8)] ${className}`}
      >
        <div className={`flex justify-center ${iconColorCls}`} aria-hidden="true">
          {icon}
        </div>
        <p className="text-[length:var(--fs-sm)] font-bold text-[var(--app-text)]">
          {title}
        </p>
        <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] max-w-md mx-auto leading-relaxed break-words">
          {description}
        </p>
        {action && (
          <div className="pt-[var(--space-4)] flex justify-center flex-wrap gap-[var(--space-8)]">
            {action}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`${APP_CARD_CLS} relative overflow-hidden p-[var(--space-24)] sm:p-[var(--space-32)] text-center ${className}`}
    >
      <div className="relative w-16 h-16 mx-auto mb-[var(--space-12)] flex items-center justify-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 64 64"
          className="absolute inset-0 w-full h-full text-[var(--club-primary)] opacity-25"
          fill="none"
        >
          <circle
            cx="32"
            cy="32"
            r="29"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeDasharray="4 4"
          />
          <circle cx="32" cy="32" r="21" stroke="currentColor" strokeWidth="1" opacity="0.55" />
        </svg>
        <div
          className={`relative w-12 h-12 rounded-[var(--r2)] bg-[var(--bg-level-3)] border border-[var(--app-border)] flex items-center justify-center shadow-[var(--shadow-sm)] ${iconColorCls}`}
        >
          {icon}
        </div>
      </div>
      <h3 className="text-[length:var(--fs-base)] font-bold text-[var(--app-text)] mb-[var(--space-4)]">
        {title}
      </h3>
      <p className="text-[length:var(--fs-sm)] text-[var(--app-text-muted)] max-w-md mx-auto leading-relaxed mb-[var(--space-16)] break-words">
        {description}
      </p>
      {action && (
        <div className="flex justify-center flex-wrap gap-[var(--space-8)]">{action}</div>
      )}
    </div>
  );
};

export const AppEmptyState = EmptyState;

export const AppSkeleton: React.FC<{ className?: string }> = ({
  className = '',
}) => (
  <div
    aria-hidden="true"
    className={`app-skeleton-shimmer rounded-[var(--r)] bg-[var(--bg-level-3)] ${className}`}
  />
);

export const Skeleton = AppSkeleton;

export const WorkspaceSkeleton: React.FC<{ label?: string }> = ({ label }) => {
  const t = useT();
  return (
  <div className="space-y-[var(--space-24)]" aria-busy="true" aria-label={label || t('skeleton.loadingData')}>
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)]">
      <div className="space-y-[var(--space-8)]">
        <AppSkeleton className="h-7 w-44 sm:w-52" />
        <AppSkeleton className="h-4 w-60 sm:w-72" />
      </div>
      <div className="flex items-center gap-[var(--space-8)]">
        <AppSkeleton className="h-10 w-28" />
        <AppSkeleton className="h-10 w-36" />
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[var(--space-12)]">
      <AppSkeleton className="h-24 rounded-[var(--r2)]" />
      <AppSkeleton className="h-24 rounded-[var(--r2)]" />
      <AppSkeleton className="h-24 rounded-[var(--r2)]" />
      <AppSkeleton className="h-24 rounded-[var(--r2)]" />
    </div>

    <div className={`${APP_CARD_CLS} p-[var(--space-16)] space-y-[var(--space-12)]`}>
      <AppSkeleton className="h-10 w-full" />
      <AppSkeleton className="h-14 w-full" />
      <AppSkeleton className="h-14 w-full" />
      <AppSkeleton className="h-14 w-full" />
      <AppSkeleton className="h-14 w-full" />
    </div>
  </div>
  );
};

export const ListSkeleton: React.FC<{ rows?: number; label?: string }> = ({
  rows = 5,
  label,
}) => {
  const t = useT();
  return (
  <div
    className={`${APP_CARD_CLS} p-[var(--space-16)] space-y-[var(--space-12)]`}
    aria-busy="true"
    aria-label={label || t('skeleton.loadingList')}
  >
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center justify-between gap-[var(--space-12)] py-[var(--space-4)]">
        <div className="space-y-[var(--space-8)] flex-1 min-w-0">
          <AppSkeleton className="h-4 w-2/3" />
          <AppSkeleton className="h-3 w-1/2" />
        </div>
        <AppSkeleton className="h-8 w-20 shrink-0" />
      </div>
    ))}
  </div>
  );
};

/* ==========================================================================
   Consolidated Core Primitives: Card, KpiCard, SectionHeader, Input, Toggle,
   ListRow, PageHero, Modal, Drawer
   ========================================================================== */

interface CardProps {
  tone?: 'level2' | 'level3';
  accentCategory?: CategoryTone;
  interactive?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: 'div' | 'section';
  onClick?: () => void;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  tone = 'level2',
  accentCategory,
  interactive = false,
  padding = 'md',
  as = 'div',
  onClick,
  className = '',
  style,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  children,
}) => {
  const isClickable = Boolean(onClick) || interactive;
  const surfaceCls =
    tone === 'level3'
      ? 'bg-[var(--bg-level-3)] border border-[var(--app-border)] rounded-[var(--r2)]'
      : 'bg-[var(--bg-level-2)] border border-[var(--app-border)] rounded-[var(--r2)] shadow-[var(--shadow-md)]';

  const padCls =
    padding === 'none'
      ? ''
      : padding === 'sm'
      ? 'p-[var(--space-12)]'
      : padding === 'lg'
      ? 'p-[var(--space-16)] sm:p-[var(--space-24)]'
      : 'p-[var(--space-16)]';

  const accentStyle: React.CSSProperties = accentCategory
    ? {
        borderTopWidth: '2px',
        borderTopColor: CATEGORY_TONE_VARS[accentCategory].color,
        ...style,
      }
    : style || {};

  const combinedCls = `${surfaceCls} ${padCls} ${
    isClickable ? 'ds-interactive' : ''
  } ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        style={accentStyle}
        className={`${combinedCls} w-full text-left cursor-pointer`}
      >
        {children}
      </button>
    );
  }

  const Tag = as;
  return (
    <Tag
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      style={accentStyle}
      className={combinedCls}
    >
      {children}
    </Tag>
  );
};

interface KpiCardProps {
  label: React.ReactNode;
  value?: React.ReactNode;
  numericValue?: number;
  formatValue?: (n: number) => string;
  suffix?: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  iconCategory?: CategoryTone;
  rightVisual?: React.ReactNode;
  progress?: {
    value: number;
    max?: number;
    tone?: ProgressTone;
  };
  footer?: React.ReactNode;
  accentCategory?: CategoryTone;
  onClick?: () => void;
  showChevron?: boolean;
  className?: string;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  numericValue,
  formatValue,
  suffix,
  hint,
  icon,
  iconCategory = 'squad',
  rightVisual,
  progress,
  footer,
  accentCategory,
  onClick,
  showChevron = false,
  className = '',
}) => {
  const iconVars = CATEGORY_TONE_VARS[iconCategory];
  const renderedValue =
    typeof numericValue === 'number' && Number.isFinite(numericValue) ? (
      <AnimatedNumber value={numericValue} format={formatValue} />
    ) : typeof value === 'number' && Number.isFinite(value) ? (
      <AnimatedNumber value={value} />
    ) : (
      value
    );

  return (
    <Card
      tone="level2"
      accentCategory={accentCategory}
      onClick={onClick}
      className={`group h-full flex flex-col justify-between gap-[var(--space-12)] ${className}`}
    >
      <div className="flex items-start justify-between gap-[var(--space-8)] min-w-0">
        <div className="min-w-0 flex-1 space-y-[var(--space-4)]">
          <p className="text-[11px] sm:text-[length:var(--fs-xs)] font-bold uppercase tracking-wider text-[var(--app-text-muted)] truncate">
            {label}
          </p>
          <div className="flex items-baseline gap-[var(--space-4)] min-w-0">
            <div className="text-[length:var(--fs-xl)] sm:text-[length:var(--fs-2xl)] font-extrabold tabular-nums text-[var(--app-text)] leading-[var(--lh-tight)] truncate">
              {renderedValue}
            </div>
            {suffix && (
              <span className="text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] font-semibold text-[var(--app-text-muted)] shrink-0">
                {suffix}
              </span>
            )}
          </div>
          {hint && (
            <p className="text-[length:var(--fs-xs)] text-[var(--app-text-secondary)] truncate">
              {hint}
            </p>
          )}
        </div>

        {rightVisual ? (
          <div className="shrink-0 club-card-icon">{rightVisual}</div>
        ) : (
          icon && (
            <div
              className="w-10 h-10 rounded-[var(--r)] border flex items-center justify-center shrink-0 club-card-icon"
              style={{
                backgroundColor: iconVars.soft,
                borderColor: iconVars.border,
                color: iconVars.text,
              }}
            >
              {icon}
            </div>
          )
        )}
      </div>

      {progress && (
        <AnimatedProgressBar
          value={progress.value}
          max={progress.max}
          tone={progress.tone}
          heightClass="h-2"
        />
      )}

      {footer && (
        <div className="flex items-center justify-between gap-[var(--space-8)] text-[length:var(--fs-xs)] text-[var(--app-text-muted)] pt-[var(--space-8)] border-t border-[var(--app-border)]/70">
          <span className="truncate">{footer}</span>
          {showChevron && (
            <ChevronRight
              className="w-4 h-4 shrink-0 transition-transform duration-[var(--dur-fast)] group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          )}
        </div>
      )}
    </Card>
  );
};

interface SectionHeaderProps {
  id?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  category?: CategoryTone;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  id,
  title,
  subtitle,
  icon,
  category = 'squad',
  badge,
  action,
  compact = false,
  className = '',
}) => {
  const toneVars = CATEGORY_TONE_VARS[category];

  return (
    <div
      className={`flex items-center justify-between gap-[var(--space-12)] ${className}`}
    >
      <div className="flex items-center gap-[var(--space-12)] min-w-0">
        {icon && (
          <div
            className="w-9 h-9 rounded-[var(--r)] border flex items-center justify-center shrink-0"
            style={{
              backgroundColor: toneVars.soft,
              borderColor: toneVars.border,
              color: toneVars.text,
            }}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h2
            id={id}
            className={
              compact
                ? 'text-[length:var(--fs-sm)] font-extrabold uppercase tracking-wider text-[var(--app-text-muted)] truncate'
                : 'text-[length:var(--fs-base)] font-extrabold text-[var(--app-text)] truncate'
            }
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {(badge || action) && (
        <div className="flex items-center gap-[var(--space-8)] shrink-0">
          {badge}
          {action}
        </div>
      )}
    </div>
  );
};

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  size?: 'sm' | 'md';
  containerClassName?: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  hint,
  error,
  leftIcon,
  rightElement,
  size = 'md',
  containerClassName = '',
  className = '',
  id,
  ...props
}) => {
  const inputId = id;
  const sizeCls =
    size === 'sm' ? 'min-h-[40px] sm:min-h-[36px] text-[length:var(--fs-xs)]' : '';
  return (
    <div className={`space-y-[var(--space-4)] ${containerClassName}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[length:var(--fs-xs)] font-bold uppercase tracking-wider text-[var(--app-text-muted)]"
        >
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="pointer-events-none absolute left-[var(--space-12)] text-[var(--app-text-muted)] flex items-center">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          {...props}
          className={`${APP_INPUT_CLS} ${sizeCls} ${leftIcon ? 'pl-9' : ''} ${
            rightElement ? 'pr-10' : ''
          } ${
            error
              ? 'border-[var(--cat-danger)] focus:border-[var(--cat-danger)]'
              : ''
          } ${className}`}
        />
        {rightElement && (
          <div className="absolute right-[var(--space-8)] flex items-center">
            {rightElement}
          </div>
        )}
      </div>
      {error ? (
        <p className="text-[length:var(--fs-xs)] text-[var(--cat-danger-text)]">{error}</p>
      ) : hint ? (
        <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
};

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  size?: 'sm' | 'md';
  ariaLabel?: string;
  className?: string;
}

export const Toggle: React.FC<ToggleProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  size = 'md',
  ariaLabel,
  className = '',
}) => {
  const trackCls = size === 'sm' ? 'w-9 h-5' : 'w-11 h-6';
  const thumbCls =
    size === 'sm'
      ? `w-3.5 h-3.5 ${checked ? 'translate-x-4' : 'translate-x-0.5'}`
      : `w-4 h-4 ${checked ? 'translate-x-6' : 'translate-x-1'}`;

  const switchEl = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={typeof label === 'string' ? undefined : ariaLabel || 'Toggle'}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center shrink-0 rounded-[var(--pill)] transition-colors duration-[var(--dur-fast)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--club-primary)] focus-visible:outline-offset-2 ${trackCls} ${
        checked ? 'bg-[var(--club-primary)]' : 'bg-[var(--app-border-strong)]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block rounded-[var(--pill)] bg-white shadow-[var(--shadow-sm)] transition-transform duration-[var(--dur-fast)] ${thumbCls}`}
      />
    </button>
  );

  if (!label && !description) {
    return <span className={className}>{switchEl}</span>;
  }

  return (
    <div
      className={`flex items-center justify-between gap-[var(--space-12)] ${className}`}
    >
      <div className="min-w-0">
        {label && (
          <div className="text-[length:var(--fs-sm)] font-semibold text-[var(--app-text)]">
            {label}
          </div>
        )}
        {description && (
          <div className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)]">
            {description}
          </div>
        )}
      </div>
      {switchEl}
    </div>
  );
};

interface ListRowProps {
  icon?: React.ReactNode;
  iconCategory?: CategoryTone;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  meta?: React.ReactNode;
  action?: React.ReactNode;
  onClick?: () => void;
  showArrow?: boolean;
  dense?: boolean;
  className?: string;
}

export const ListRow: React.FC<ListRowProps> = ({
  icon,
  iconCategory = 'neutral',
  title,
  subtitle,
  badge,
  meta,
  action,
  onClick,
  showArrow = false,
  dense = false,
  className = '',
}) => {
  const iconVars = CATEGORY_TONE_VARS[iconCategory];
  const padCls = dense ? 'p-[var(--space-8)] sm:px-[var(--space-12)]' : 'p-[var(--space-12)]';

  const content = (
    <>
      <div className="flex items-start gap-[var(--space-12)] min-w-0 flex-1">
        {icon && (
          <div
            className="w-9 h-9 rounded-[var(--r)] border flex items-center justify-center shrink-0 mt-0.5"
            style={{
              backgroundColor: iconVars.soft,
              borderColor: iconVars.border,
              color: iconVars.text,
            }}
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-[var(--space-4)]">
          {(badge || meta) && (
            <div className="flex flex-wrap items-center gap-[var(--space-8)]">
              {badge}
              {meta && (
                <span className="text-[11px] font-semibold text-[var(--app-text-muted)]">
                  {meta}
                </span>
              )}
            </div>
          )}
          <div className="text-[length:var(--fs-sm)] font-bold text-[var(--app-text)] break-words">
            {title}
          </div>
          {subtitle && (
            <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] break-words">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action && (
        <div className="shrink-0 w-full sm:w-auto">{action}</div>
      )}
      {!action && showArrow && (
        <ChevronRight
          className="w-4 h-4 text-[var(--app-text-muted)] shrink-0"
          aria-hidden="true"
        />
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`w-full rounded-[var(--r)] bg-[var(--bg-level-3)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] ${padCls} flex items-center justify-between gap-[var(--space-12)] text-left ds-interactive cursor-pointer ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      className={`rounded-[var(--r)] bg-[var(--bg-level-3)]/85 hover:bg-[var(--bg-level-3)] border border-[var(--app-border)] ${padCls} flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--space-12)] transition-colors duration-[var(--dur-fast)] ${className}`}
    >
      {content}
    </div>
  );
};

/**
 * Debounce hook for search fields to avoid excessive re-filtering on mobile.
 */
export function useDebouncedValue<T>(value: T, delayMs = 220): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

/**
 * Desktop Table Column Visibility Hook & Selector Control
 */
export interface ColumnDef {
  id: string;
  label: string;
  defaultVisible?: boolean;
  locked?: boolean;
}

export function useColumnVisibility(storageKey: string, columns: ColumnDef[]) {
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(`eafc_cols_${storageKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((x) => typeof x === 'string');
        }
      }
    } catch {
      // Ignore storage errors
    }
    return columns
      .filter((c) => c.defaultVisible === false && !c.locked)
      .map((c) => c.id);
  });

  const isVisible = useCallback(
    (colId: string) => {
      const def = columns.find((c) => c.id === colId);
      if (def?.locked) return true;
      return !hiddenIds.includes(colId);
    },
    [columns, hiddenIds]
  );

  const toggleColumn = useCallback(
    (colId: string) => {
      const def = columns.find((c) => c.id === colId);
      if (def?.locked) return;
      setHiddenIds((prev) => {
        const next = prev.includes(colId)
          ? prev.filter((id) => id !== colId)
          : [...prev, colId];
        try {
          window.localStorage.setItem(
            `eafc_cols_${storageKey}`,
            JSON.stringify(next)
          );
        } catch {
          // Ignore
        }
        return next;
      });
    },
    [columns, storageKey]
  );

  const resetColumns = useCallback(() => {
    const defHidden = columns
      .filter((c) => c.defaultVisible === false && !c.locked)
      .map((c) => c.id);
    setHiddenIds(defHidden);
    try {
      window.localStorage.removeItem(`eafc_cols_${storageKey}`);
    } catch {
      // Ignore
    }
  }, [columns, storageKey]);

  const hiddenCount = hiddenIds.filter((id) =>
    columns.some((c) => c.id === id && !c.locked)
  ).length;

  return {
    isVisible,
    toggleColumn,
    resetColumns,
    hiddenCount,
  };
}

interface ColumnVisibilityControlProps {
  columns: ColumnDef[];
  isVisible: (id: string) => boolean;
  onToggle: (id: string) => void;
  onReset: () => void;
  hiddenCount?: number;
}

export const ColumnVisibilityControl: React.FC<ColumnVisibilityControlProps> = ({
  columns,
  isVisible,
  onToggle,
  onReset,
  hiddenCount = 0,
}) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onPointer = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('touchstart', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('touchstart', onPointer);
    };
  }, [open]);

  const toggleable = columns.filter((c) => !c.locked);
  if (toggleable.length === 0) return null;

  return (
    <div className="relative hidden md:inline-block shrink-0">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
          open || hiddenCount > 0
            ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
            : 'bg-[var(--app-surface)] hover:bg-[var(--app-surface-hover)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)]'
        }`}
      >
        <Columns3 className="w-3.5 h-3.5 shrink-0" />
        <span>{t('tableControls.columns')}</span>
        {hiddenCount > 0 && (
          <span className="text-[11px] opacity-85 tabular-nums">
            ({toggleable.length - hiddenCount}/{toggleable.length})
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          role="menu"
          className="app-popover-in absolute right-0 mt-1.5 w-60 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl shadow-[var(--app-shadow-lg)] p-2 z-40"
        >
          <div className="flex items-center justify-between px-2 py-1.5 border-b border-[var(--app-border)] mb-1">
            <span className="text-xs font-bold text-[var(--app-text)]">
              {t('tableControls.showColumns')}
            </span>
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={onReset}
                className="text-xs font-semibold text-[var(--club-accent-text)] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('common.reset')}</span>
              </button>
            )}
          </div>
          <div className="max-h-64 overflow-y-auto space-y-0.5 py-1">
            {toggleable.map((col) => {
              const checked = isVisible(col.id);
              return (
                <label
                  key={col.id}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl hover:bg-[var(--app-surface-2)] text-xs text-[var(--app-text)] cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggle(col.id)}
                    className="w-4 h-4 rounded border-[var(--app-border-strong)] accent-[var(--club-primary)] cursor-pointer"
                  />
                  <span className="truncate">{col.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Three-dot Action Menu for Mobile Cards (and compact desktop rows)
 */
export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger' | 'accent';
  title?: string;
}

export const ResponsiveActionMenu: React.FC<{
  items: ActionMenuItem[];
  ariaLabel?: string;
}> = ({ items, ariaLabel }) => {
  const t = useT();
  const resolvedAriaLabel = ariaLabel ?? t('tableControls.actionMenu');
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onPointer = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (btnRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('touchstart', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('touchstart', onPointer);
    };
  }, [open]);

  if (items.length === 0) return null;

  return (
    <div className="relative shrink-0">
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((p) => !p);
        }}
        aria-label={resolvedAriaLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl bg-[var(--app-surface-2)] hover:bg-[var(--app-surface-hover)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text)] transition-colors cursor-pointer"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="menu"
          className="app-popover-in absolute right-0 mt-1.5 w-48 bg-[var(--app-surface)] border border-[var(--app-border)] rounded-2xl shadow-[var(--app-shadow-lg)] p-1.5 z-40"
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              title={item.title}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                item.onClick();
              }}
              className={`w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                item.tone === 'danger'
                  ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                  : item.tone === 'accent'
                  ? 'text-[var(--club-accent-text)] hover:bg-[var(--club-primary-soft)]'
                  : 'text-[var(--app-text)] hover:bg-[var(--app-surface-2)]'
              }`}
            >
              {item.icon && <span className="shrink-0">{item.icon}</span>}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Progressive Pagination / "Muat lagi" Bar for long lists
 */
interface LoadMoreControlsProps {
  totalCount: number;
  visibleCount: number;
  step?: number;
  onLoadMore: (nextCount: number) => void;
  itemLabel?: string;
}

export const LoadMoreControls: React.FC<LoadMoreControlsProps> = ({
  totalCount,
  visibleCount,
  step = 20,
  onLoadMore,
  itemLabel,
}) => {
  const t = useT();
  if (totalCount <= visibleCount) return null;
  const shown = Math.min(visibleCount, totalCount);
  const remaining = totalCount - shown;
  const nextBatch = Math.min(step, remaining);
  const resolvedItemLabel = itemLabel ?? t('tableControls.entryLabel');

  return (
    <div className="px-4 py-3 border-t border-[var(--app-border)] bg-[var(--app-surface-2)]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
        {t('tableControls.showing')} <strong className="text-[var(--app-text)]">{shown}</strong>{' '}
        {t('tableControls.of')}{' '}
        <strong className="text-[var(--app-text)]">{totalCount}</strong> {resolvedItemLabel}
      </span>
      <div className="flex items-center gap-2">
        <AppButton
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onLoadMore(Math.min(totalCount, visibleCount + step))}
          className="w-full sm:w-auto"
        >
          <ChevronDown className="w-3.5 h-3.5" />
          <span>{t('tableControls.loadMore', { count: nextBatch })}</span>
        </AppButton>
        {remaining > step && (
          <AppButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onLoadMore(totalCount)}
          >
            <span>
              {t('common.all')} ({totalCount})
            </span>
          </AppButton>
        )}
      </div>
    </div>
  );
};

/**
 * Mobile Filter Sheet Trigger & Desktop Inline Filter Wrapper
 */
interface ResponsiveFilterDrawerProps {
  activeFilterCount?: number;
  onResetFilters?: () => void;
  children: React.ReactNode;
  className?: string;
}

export const ResponsiveFilterControls: React.FC<ResponsiveFilterDrawerProps> = ({
  activeFilterCount = 0,
  onResetFilters,
  children,
  className = '',
}) => {
  const t = useT();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <>
      {/* Mobile Trigger */}
      <div className={`flex md:hidden items-center gap-2 ${className}`}>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
            activeFilterCount > 0
              ? 'bg-[var(--club-primary-soft)] border-[var(--club-primary-border)] text-[var(--club-accent-text)]'
              : 'bg-[var(--app-surface-2)] border-[var(--app-border)] text-[var(--app-text)]'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 shrink-0" />
          <span>{t('tableControls.filter')}</span>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[var(--club-primary)] text-[var(--club-primary-fg)] text-[10px] font-extrabold leading-none tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>
        {activeFilterCount > 0 && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="min-h-[44px] px-2.5 text-xs font-semibold text-[var(--club-accent-text)] cursor-pointer"
          >
            {t('common.reset')}
          </button>
        )}
      </div>

      {/* Desktop Inline Controls */}
      <div className={`hidden md:flex flex-wrap items-center gap-2 ${className}`}>
        {children}
      </div>

      {/* Mobile Bottom Sheet */}
      {mobileOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="app-backdrop-in fixed inset-0 z-50 md:hidden bg-black/60 backdrop-blur-xs flex items-end justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={t('tableControls.filterList')}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileOpen(false);
            }}
          >
            <div className="app-sheet-slide w-full max-w-lg bg-[var(--app-surface)] border-t border-[var(--app-border)] rounded-t-2xl shadow-[var(--app-shadow-lg)] flex flex-col max-h-[82dvh] overflow-hidden text-[var(--app-text)]">
              <div className="px-4 py-3.5 border-b border-[var(--app-border)] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-[var(--club-accent-text)]" />
                  <h3 className="text-sm font-bold text-[var(--app-text)]">
                    {t('tableControls.filterAndSort')}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label={t('tableControls.closeFilter')}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-3 flex-1 flex flex-col">
                {children}
              </div>
              <div className="px-4 py-3 pb-safe border-t border-[var(--app-border)] bg-[var(--app-surface-2)] flex items-center justify-between gap-2 shrink-0">
                {onResetFilters ? (
                  <AppButton
                    type="button"
                    variant="outline"
                    onClick={() => {
                      onResetFilters();
                      setMobileOpen(false);
                    }}
                  >
                    {t('common.reset')}
                  </AppButton>
                ) : (
                  <div />
                )}
                <AppButton
                  type="button"
                  variant="primary"
                  onClick={() => setMobileOpen(false)}
                >
                  {t('tableControls.apply')}
                </AppButton>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

/**
 * Horizontal Table Scroll Container with Dynamic Edge Shadow Indicators
 */
interface ScrollableTableContainerProps {
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
}

export const ScrollableTableContainer: React.FC<ScrollableTableContainerProps> = ({
  children,
  className = '',
  innerClassName = '',
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollShadows = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScroll > 2 && el.scrollLeft < maxScroll - 2);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateScrollShadows();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        updateScrollShadows();
      });
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }
    window.addEventListener('resize', updateScrollShadows);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateScrollShadows);
    };
  }, [updateScrollShadows, children]);

  return (
    <div className={`relative ${className}`}>
      <div
        ref={scrollerRef}
        onScroll={updateScrollShadows}
        className={`overflow-x-auto overflow-y-auto max-h-[72vh] overscroll-x-contain app-sticky-table ${innerClassName}`}
      >
        {children}
      </div>

      {/* Left Scroll Shadow Cue */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 left-0 w-6 z-10 transition-opacity duration-150 bg-gradient-to-r from-[var(--app-surface)]/95 via-[var(--app-surface)]/55 to-transparent shadow-[inset_8px_0_10px_-8px_rgba(15,23,42,0.28)] dark:shadow-[inset_8px_0_10px_-8px_rgba(0,0,0,0.65)] ${
          canScrollLeft ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Right Scroll Shadow Cue */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 right-0 w-6 z-10 transition-opacity duration-150 bg-gradient-to-l from-[var(--app-surface)]/95 via-[var(--app-surface)]/55 to-transparent shadow-[inset_-8px_0_10px_-8px_rgba(15,23,42,0.28)] dark:shadow-[inset_-8px_0_10px_-8px_rgba(0,0,0,0.65)] ${
          canScrollRight ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};

/**
 * Table Density Hook & Segmented Control ("Nyaman" / "Padat")
 */
export type TableDensity = 'comfortable' | 'compact';

export function useTableDensity(
  storageKey: string,
  defaultDensity: TableDensity = 'comfortable'
) {
  const [density, setDensityState] = useState<TableDensity>(() => {
    try {
      const raw = window.localStorage.getItem(`eafc_density_${storageKey}`);
      if (raw === 'compact' || raw === 'comfortable') return raw;
    } catch {
      // Ignore storage errors
    }
    return defaultDensity;
  });

  const setDensity = useCallback(
    (next: TableDensity) => {
      setDensityState(next);
      try {
        window.localStorage.setItem(`eafc_density_${storageKey}`, next);
      } catch {
        // Ignore storage errors
      }
    },
    [storageKey]
  );

  return {
    density,
    setDensity,
    isCompact: density === 'compact',
  };
}

interface TableDensityControlProps {
  density: TableDensity;
  onChange: (next: TableDensity) => void;
  className?: string;
}

export const TableDensityControl: React.FC<TableDensityControlProps> = ({
  density,
  onChange,
  className = '',
}) => {
  const t = useT();
  return (
  <div
    role="group"
    aria-label={t('tableControls.rowDensity')}
    className={`hidden md:inline-flex items-center p-0.5 rounded-xl bg-[var(--app-surface-2)] border border-[var(--app-border)] shrink-0 ${className}`}
  >
    {(
      [
        { id: 'comfortable' as TableDensity, label: t('tableControls.comfortable') },
        { id: 'compact' as TableDensity, label: t('tableControls.compact') },
      ]
    ).map((opt) => {
      const active = density === opt.id;
      return (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          aria-pressed={active}
          className={`min-h-[32px] px-2.5 py-1 rounded-[10px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            active
              ? 'bg-[var(--app-surface)] text-[var(--club-accent-text)] shadow-xs'
              : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
          }`}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
  );
};

/**
 * Compact Hero Band for Operational Pages (Module Accent, Icon, Title, Subtitle, Actions, 3 Key Numbers)
 */
export interface HeroStatItem {
  label: string;
  value?: React.ReactNode;
  numericValue?: number;
  formatValue?: (n: number) => string;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
}

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface PageHeroProps {
  title: React.ReactNode;
  titleKey?: string;
  eyebrow?: React.ReactNode;
  subtitle?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  clubName?: string;
  identity?: ClubIdentity;
  moduleGroup?: ModuleGroupId;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}

function getHeroPatternStyle(pattern: ClubHeroPattern | undefined): React.CSSProperties | undefined {
  switch (pattern || 'pitch') {
    case 'stripes':
      return {
        backgroundImage:
          'repeating-linear-gradient(90deg, color-mix(in srgb, var(--club-primary) 7%, transparent) 0px, color-mix(in srgb, var(--club-primary) 7%, transparent) 22px, color-mix(in srgb, var(--club-secondary) 4%, transparent) 22px, color-mix(in srgb, var(--club-secondary) 4%, transparent) 44px)',
      };
    case 'diagonal':
      return {
        backgroundImage:
          'repeating-linear-gradient(-45deg, color-mix(in srgb, var(--club-primary) 7%, transparent) 0px, color-mix(in srgb, var(--club-primary) 7%, transparent) 14px, transparent 14px, transparent 34px)',
      };
    case 'plain':
      return undefined;
    case 'pitch':
    default:
      return {
        backgroundImage:
          'linear-gradient(90deg, color-mix(in srgb, var(--club-primary) 5%, transparent) 1px, transparent 1px), linear-gradient(0deg, color-mix(in srgb, var(--club-primary) 5%, transparent) 1px, transparent 1px)',
        backgroundSize: '36px 36px',
      };
  }
}

export const PageHero: React.FC<PageHeroProps> = ({
  title,
  titleKey,
  eyebrow,
  subtitle,
  breadcrumbs,
  clubName,
  identity,
  moduleGroup = 'squad',
  icon,
  actions,
  footer,
  className = '',
}) => {
  const t = useT();
  const accent = MODULE_GROUP_ACCENTS[moduleGroup] ?? MODULE_GROUP_ACCENTS.squad;
  const patternStyle = getHeroPatternStyle(identity?.heroPattern);

  return (
    <section
      className={`bg-[var(--bg-level-2)] border border-[var(--app-border)] rounded-[var(--r3)] shadow-[var(--shadow-md)] relative p-[var(--space-16)] sm:p-[var(--space-24)] overflow-hidden ${className}`}
    >
      {/* Jersey / Pitch Pattern Layer */}
      {patternStyle && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-85"
          style={patternStyle}
        />
      )}

      {/* Top Club / Category Gradient Accent Line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2.5px] opacity-90"
        style={{
          background:
            moduleGroup === 'squad'
              ? 'linear-gradient(90deg, var(--club-primary), var(--club-secondary), transparent 90%)'
              : `linear-gradient(90deg, ${accent.color}, transparent 85%)`,
        }}
      />

      {/* Ambient Floodlight Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-14 w-80 h-48 rounded-[var(--pill)] blur-3xl opacity-50"
        style={{ background: accent.gradientTop }}
      />

      {/* Club Name Watermark from Club Identity */}
      {clubName && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute -bottom-3 right-3 sm:right-6 font-black uppercase tracking-tighter leading-none text-4xl sm:text-6xl lg:text-7xl text-[var(--club-primary)] opacity-[0.045] dark:opacity-[0.06] whitespace-nowrap max-w-[85%] truncate"
        >
          {clubName}
        </div>
      )}

      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-[var(--space-16)]">
        <div className="space-y-[var(--space-8)] min-w-0">
          {breadcrumbs && breadcrumbs.length > 0 && (
            <nav
              aria-label={t('common.breadcrumb')}
              className="flex flex-wrap items-center gap-[var(--space-4)] text-[length:var(--fs-xs)] font-semibold text-[var(--app-text-muted)]"
            >
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    {idx > 0 && (
                      <ChevronRight
                        className="w-3.5 h-3.5 opacity-60 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    {crumb.onClick && !isLast ? (
                      <button
                        type="button"
                        onClick={crumb.onClick}
                        className="hover:text-[var(--club-accent-text)] transition-colors duration-[var(--dur-fast)] cursor-pointer rounded-[var(--r)] focus-visible:outline-2 focus-visible:outline-[var(--club-primary)] focus-visible:outline-offset-2"
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span
                        aria-current={isLast ? 'page' : undefined}
                        className={
                          isLast
                            ? 'text-[var(--club-accent-text)] font-bold'
                            : 'text-[var(--app-text-secondary)]'
                        }
                      >
                        {crumb.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          )}

          <div className="flex items-start gap-[var(--space-12)] min-w-0">
            {identity?.logoDataUrl ? (
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-[var(--r2)] bg-[var(--bg-level-3)] border border-[var(--app-border)] flex items-center justify-center shrink-0 overflow-hidden p-1 shadow-[var(--shadow-sm)]">
                <img
                  src={identity.logoDataUrl}
                  alt={clubName ? `${t('common.clubLogo')} ${clubName}` : t('common.clubLogo')}
                  className="w-full h-full object-contain"
                />
              </div>
            ) : (
              icon && (
                <div
                  className="w-10 h-10 sm:w-11 sm:h-11 rounded-[var(--r)] border flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    backgroundColor: accent.soft,
                    borderColor: accent.border,
                    color: accent.color,
                  }}
                >
                  {icon}
                </div>
              )
            )}

            <div className="min-w-0 space-y-[var(--space-4)]">
              {eyebrow && (
                <div
                  className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-[var(--space-8)] ${accent.textClass}`}
                >
                  {eyebrow}
                </div>
              )}
              <h1
                key={titleKey}
                className={`${
                  titleKey ? 'home-date-swap ' : ''
                }text-[length:var(--fs-2xl)] sm:text-[length:var(--fs-3xl)] font-extrabold tracking-tight leading-[var(--lh-tight)] text-balance bg-gradient-to-r from-[var(--app-text)] via-[var(--app-text)] to-[var(--club-accent-text)] bg-clip-text text-transparent`}
              >
                {title}
              </h1>
              {subtitle && (
                <p className="text-[length:var(--fs-sm)] text-[var(--app-text-secondary)] max-w-2xl leading-[var(--lh-normal)] break-words">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
        </div>

        {actions && (
          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-[var(--space-8)] shrink-0 w-full sm:w-auto">
            {actions}
          </div>
        )}
      </div>

      {footer && (
        <div className="relative mt-[var(--space-16)] pt-[var(--space-12)] border-t border-[var(--app-border)]">
          {footer}
        </div>
      )}
    </section>
  );
};

interface PageHeroBandProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  eyebrow?: React.ReactNode;
  moduleGroup?: ModuleGroupId;
  icon?: React.ReactNode;
  stats: HeroStatItem[];
  actions?: React.ReactNode;
  belowStats?: React.ReactNode;
  className?: string;
}

export const PageHeroBand: React.FC<PageHeroBandProps> = ({
  title,
  subtitle,
  eyebrow,
  moduleGroup = 'squad',
  icon,
  stats,
  actions,
  belowStats,
  className = '',
}) => {
  const accent = MODULE_GROUP_ACCENTS[moduleGroup] ?? MODULE_GROUP_ACCENTS.squad;

  const getToneCls = (tone: HeroStatItem['tone']) => {
    switch (tone) {
      case 'accent':
        return 'text-[var(--club-accent-text)]';
      case 'success':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'warning':
        return 'text-amber-600 dark:text-amber-400';
      case 'danger':
        return 'text-rose-600 dark:text-rose-400';
      default:
        return 'text-[var(--app-text)]';
    }
  };

  const visibleStats = stats.slice(0, 4);
  const statsGridCols =
    visibleStats.length >= 4
      ? 'sm:grid-cols-2 lg:grid-cols-4'
      : visibleStats.length === 2
      ? 'sm:grid-cols-2'
      : 'sm:grid-cols-3';

  const renderStatValue = (stat: HeroStatItem) => {
    if (typeof stat.numericValue === 'number' && Number.isFinite(stat.numericValue)) {
      return (
        <AnimatedNumber
          value={stat.numericValue}
          format={stat.formatValue}
        />
      );
    }
    if (typeof stat.value === 'number' && Number.isFinite(stat.value)) {
      return <AnimatedNumber value={stat.value} />;
    }
    return stat.value;
  };

  return (
    <section
      className={`${APP_CARD_CLS} relative p-4 sm:p-5 space-y-4 overflow-hidden ${className}`}
    >
      {/* Subtle Stadium Floodlight Accent Wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-85"
        style={{
          background: `linear-gradient(90deg, ${accent.color}, transparent 85%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-12 w-72 h-44 rounded-full blur-3xl opacity-55"
        style={{ background: accent.gradientTop }}
      />

      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {icon && (
            <div
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl border flex items-center justify-center shrink-0 mt-0.5"
              style={{
                backgroundColor: accent.soft,
                borderColor: accent.border,
                color: accent.color,
              }}
            >
              {icon}
            </div>
          )}
          <div className="min-w-0 space-y-1">
            {eyebrow && (
              <div
                className={`text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${accent.textClass}`}
              >
                {eyebrow}
              </div>
            )}
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight text-balance bg-gradient-to-r from-[var(--app-text)] via-[var(--app-text)] to-[var(--club-accent-text)] bg-clip-text text-transparent">
              {title}
            </h1>
            {subtitle && (
              <div className="text-xs sm:text-sm text-[var(--app-text-muted)] leading-relaxed break-words max-w-3xl">
                {subtitle}
              </div>
            )}
          </div>
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {actions}
          </div>
        )}
      </div>

      {visibleStats.length > 0 && (
        <div
          className={`relative grid grid-cols-1 ${statsGridCols} gap-2.5 sm:gap-3 pt-3 border-t border-[var(--app-border)]`}
          style={
            {
              '--module-accent-soft': accent.soft,
              '--module-accent-border': accent.border,
            } as React.CSSProperties
          }
        >
          {visibleStats.map((stat, idx) => (
            <div
              key={idx}
              className="group app-stagger-item rounded-xl bg-gradient-to-br from-[var(--app-surface-2)]/95 to-[var(--app-surface)]/80 hover:from-[var(--app-surface-2)] hover:to-[var(--app-surface-2)] border border-[var(--app-border)] hover:border-[var(--module-accent-border)] px-3.5 py-2.5 flex items-center justify-between gap-2.5 min-w-0 transition-[background-color,border-color,box-shadow,transform] duration-200 hover:-translate-y-1 hover:shadow-[0_12px_26px_-10px_var(--module-accent-soft)]"
              style={{ '--stagger-index': idx } as React.CSSProperties}
            >
              <div className="flex flex-col justify-between gap-0.5 min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] truncate">
                  {stat.label}
                </span>
                <div
                  className={`text-lg sm:text-xl font-extrabold tabular-nums leading-tight truncate ${getToneCls(
                    stat.tone
                  )}`}
                >
                  {renderStatValue(stat)}
                </div>
                {stat.hint && (
                  <div className="text-[11px] text-[var(--app-text-muted)] truncate">
                    {stat.hint}
                  </div>
                )}
              </div>
              {stat.icon && (
                <div
                  className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 opacity-90 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3"
                  style={{
                    backgroundColor: accent.soft,
                    borderColor: accent.border,
                    color: accent.color,
                  }}
                >
                  {stat.icon}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {belowStats && <div className="relative">{belowStats}</div>}
    </section>
  );
};

/**
 * Responsive Modal: Full-screen (or bottom sheet) on mobile (<768px) with sticky header & sticky footer;
 * centered dialog box on tablet/desktop (>=768px).
 */
interface ResponsiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  maxWidthClass?: string;
  mobileVariant?: 'fullscreen' | 'bottom-sheet';
  footer?: React.ReactNode;
  children: React.ReactNode;
  closeDisabled?: boolean;
}

export const ResponsiveModal: React.FC<ResponsiveModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  maxWidthClass = 'md:max-w-lg',
  mobileVariant = 'fullscreen',
  footer,
  children,
  closeDisabled = false,
}) => {
  const t = useT();
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !closeDisabled) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, closeDisabled]);

  if (!isOpen || typeof document === 'undefined') return null;

  const mobileShellCls =
    mobileVariant === 'bottom-sheet'
      ? 'app-sheet-slide md:app-modal-pop w-full rounded-t-[20px] max-h-[92dvh] md:rounded-[20px] md:max-h-[90vh]'
      : 'app-modal-pop w-full h-[100dvh] rounded-none md:h-auto md:max-h-[90vh] md:rounded-[20px]';

  return createPortal(
    <div
      className="app-backdrop-in fixed inset-0 z-[70] bg-black/65 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !closeDisabled) {
          onClose();
        }
      }}
    >
      <div
        className={`${mobileShellCls} ${maxWidthClass} bg-[var(--app-surface)] border-t md:border border-[var(--app-border)] shadow-[var(--app-shadow-lg)] flex flex-col overflow-hidden text-[var(--app-text)]`}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 px-4 sm:px-5 py-3.5 pt-safe border-b border-[var(--app-border)] bg-[var(--app-surface)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-extrabold text-[var(--app-text)] tracking-tight truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-[var(--app-text-muted)] truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={closeDisabled}
            onClick={onClose}
            aria-label={t('tableControls.closeDialog')}
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-2)] transition-colors cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {children}
        </div>

        {/* Sticky Footer */}
        {footer && (
          <div className="sticky bottom-0 z-10 px-4 sm:px-5 py-3 pb-safe border-t border-[var(--app-border)] bg-[var(--app-surface-2)]/95 backdrop-blur-xs shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export const Modal = ResponsiveModal;

interface DrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  side?: 'left' | 'right' | 'bottom';
  maxWidthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const Drawer: React.FC<DrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  side = 'right',
  maxWidthClass = 'max-w-md',
  footer,
  children,
}) => {
  const t = useT();
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isBottom = side === 'bottom';
  const containerAlign = isBottom
    ? 'items-end justify-center'
    : side === 'left'
    ? 'items-stretch justify-start'
    : 'items-stretch justify-end';
  const shellCls = isBottom
    ? `app-sheet-slide w-full ${maxWidthClass} rounded-t-[var(--r3)] max-h-[88dvh] border-t`
    : `${side === 'left' ? 'app-drawer-in border-r' : 'app-modal-pop border-l'} w-full ${maxWidthClass} h-full`;

  return createPortal(
    <div
      className={`app-backdrop-in fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex ${containerAlign}`}
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`${shellCls} bg-[var(--bg-level-2)] border-[var(--app-border)] shadow-[var(--shadow-lg)] flex flex-col overflow-hidden text-[var(--app-text)]`}
      >
        <div className="px-[var(--space-16)] py-[var(--space-12)] border-b border-[var(--app-border)] flex items-center justify-between gap-[var(--space-12)] shrink-0">
          <div className="flex items-center gap-[var(--space-8)] min-w-0">
            {icon && <div className="shrink-0">{icon}</div>}
            <div className="min-w-0">
              <h2 className="text-[length:var(--fs-base)] font-extrabold text-[var(--app-text)] truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-[length:var(--fs-xs)] text-[var(--app-text-muted)] truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('tableControls.closePanel')}
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-[var(--r)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--bg-level-3)] transition-colors duration-[var(--dur-fast)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-[var(--space-16)] space-y-[var(--space-16)]">
          {children}
        </div>
        {footer && (
          <div className="px-[var(--space-16)] py-[var(--space-12)] pb-safe border-t border-[var(--app-border)] bg-[var(--bg-level-3)] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
