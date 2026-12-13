export type ThemeMode = 'light' | 'dark';

export interface ClubColorPreset {
  id: string;
  name: string;
  primary: string;
  secondary: string;
}

export const DEFAULT_CLUB_PRIMARY_COLOR = '#10b981';
export const DEFAULT_CLUB_SECONDARY_COLOR = '#0ea5e9';

export const CLUB_COLOR_PRESETS: ClubColorPreset[] = [
  {
    id: 'emerald-sky',
    name: 'Zamrud Klasik',
    primary: '#10b981',
    secondary: '#0ea5e9',
  },
  {
    id: 'crimson-slate',
    name: 'Merah Klasik',
    primary: '#dc2626',
    secondary: '#f59e0b',
  },
  {
    id: 'royal-gold',
    name: 'Biru Kerajaan',
    primary: '#2563eb',
    secondary: '#eab308',
  },
  {
    id: 'black-gold',
    name: 'Emas & Arang',
    primary: '#d97706',
    secondary: '#38bdf8',
  },
  {
    id: 'claret-blue',
    name: 'Merah Tua & Langit',
    primary: '#9f1239',
    secondary: '#0284c7',
  },
  {
    id: 'sky-navy',
    name: 'Biru Langit',
    primary: '#0284c7',
    secondary: '#10b981',
  },
  {
    id: 'royal-violet',
    name: 'Ungu Bangsawan',
    primary: '#7c3aed',
    secondary: '#ec4899',
  },
  {
    id: 'orange-teal',
    name: 'Oranye Dinamis',
    primary: '#ea580c',
    secondary: '#0d9488',
  },
];

export function normalizeHexColor(
  value: string | undefined | null,
  fallback: string
): string {
  const raw = (value || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    const r = raw[1];
    const g = raw[2];
    const b = raw[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback.toLowerCase();
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex, '#10b981').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const lumA = relativeLuminance(a.r, a.g, a.b);
  const lumB = relativeLuminance(b.r, b.g, b.b);
  const brightest = Math.max(lumA, lumB);
  const darkest = Math.min(lumA, lumB);
  return (brightest + 0.05) / (darkest + 0.05);
}

/**
 * Returns accessible foreground color (#090d16 or #ffffff) against a solid background hex.
 */
export function getContrastTextColor(bgHex: string): '#090d16' | '#ffffff' {
  const darkRatio = getContrastRatio(bgHex, '#090d16');
  const whiteRatio = getContrastRatio(bgHex, '#ffffff');
  return darkRatio >= whiteRatio ? '#090d16' : '#ffffff';
}

function mixHex(hexA: string, hexB: string, weightB: number): string {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const wA = 1 - weightB;
  return rgbToHex(
    a.r * wA + b.r * weightB,
    a.g * wA + b.g * weightB,
    a.b * wA + b.b * weightB
  );
}

/**
 * Ensures an accent color used as text on a surface background meets WCAG AA (~4.5:1).
 */
export function ensureReadableAccentText(
  accentHex: string,
  themeMode: ThemeMode
): string {
  const surfaceBg = themeMode === 'dark' ? '#0f1726' : '#ffffff';
  const targetTarget = themeMode === 'dark' ? '#f8fafc' : '#0f172a';
  let current = normalizeHexColor(accentHex, DEFAULT_CLUB_PRIMARY_COLOR);
  for (let step = 0; step <= 10; step++) {
    if (getContrastRatio(current, surfaceBg) >= 4.6) {
      return current;
    }
    current = mixHex(accentHex, targetTarget, (step + 1) * 0.09);
  }
  return current;
}

export function computeHoverShade(hex: string, themeMode: ThemeMode): string {
  return themeMode === 'dark'
    ? mixHex(hex, '#ffffff', 0.16)
    : mixHex(hex, '#090d16', 0.14);
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyThemeCssVars(
  themeMode: ThemeMode,
  rawPrimary?: string,
  rawSecondary?: string
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const primary = normalizeHexColor(rawPrimary, DEFAULT_CLUB_PRIMARY_COLOR);
  const secondary = normalizeHexColor(rawSecondary, DEFAULT_CLUB_SECONDARY_COLOR);

  const primaryFg = getContrastTextColor(primary);
  const secondaryFg = getContrastTextColor(secondary);
  const primaryHover = computeHoverShade(primary, themeMode);
  const secondaryHover = computeHoverShade(secondary, themeMode);
  const primaryText = ensureReadableAccentText(primary, themeMode);
  const secondaryText = ensureReadableAccentText(secondary, themeMode);

  root.style.setProperty('--club-primary', primary);
  root.style.setProperty('--club-primary-hover', primaryHover);
  root.style.setProperty('--club-primary-fg', primaryFg);
  root.style.setProperty('--club-accent-text', primaryText);
  root.style.setProperty(
    '--club-primary-soft',
    hexToRgba(primary, themeMode === 'dark' ? 0.16 : 0.11)
  );
  root.style.setProperty(
    '--club-primary-border',
    hexToRgba(primary, themeMode === 'dark' ? 0.36 : 0.32)
  );

  root.style.setProperty('--club-secondary', secondary);
  root.style.setProperty('--club-secondary-hover', secondaryHover);
  root.style.setProperty('--club-secondary-fg', secondaryFg);
  root.style.setProperty('--club-secondary-text', secondaryText);
  root.style.setProperty(
    '--club-secondary-soft',
    hexToRgba(secondary, themeMode === 'dark' ? 0.16 : 0.11)
  );
  root.style.setProperty(
    '--club-secondary-border',
    hexToRgba(secondary, themeMode === 'dark' ? 0.36 : 0.32)
  );
}
