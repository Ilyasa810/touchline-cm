# Sistem Desain — EA FC Career Companion

Panduan ringkas token dan komponen bersama untuk menjaga konsistensi tampilan di semua halaman.  
Sumber kebenaran: [index.css](file:///E:/web-ea-fc-career-companion/src/index.css) dan [DesignSystem.tsx](file:///E:/web-ea-fc-career-companion/src/components/ui/DesignSystem.tsx). Halaman percontohan: [BerandaView.tsx](file:///E:/web-ea-fc-career-companion/src/components/BerandaView.tsx).

---

## 1. Token CSS (`src/index.css`)

### Latar Bertingkat (3 Level) & Teks
- `--bg-level-1` (`--app-bg`): kanvas utama aplikasi (`#f4f6f9` terang / `#0a0b0f` gelap)
- `--bg-level-2` (`--app-surface`): permukaan kartu & panel (`#ffffff` terang / `#12141e` gelap)
- `--bg-level-3` (`--app-surface-2`): permukaan bersarang, input, dan baris tonal (`#eef2f6` terang / `#191c2b` gelap)
- Border & teks: `--app-border`, `--app-border-strong`, `--app-surface-hover`, `--app-text`, `--app-text-secondary`, `--app-text-muted`

### Warna Klub & Kategori
- Warna klub per save (diatur oleh `ThemeContext` / `utils/theme.ts`): `--club-primary`, `--club-primary-hover`, `--club-primary-fg`, `--club-accent-text`, `--club-primary-soft`, `--club-primary-border`, serta pasangan `--club-secondary*`
- Warna kategori (`--cat-{name}`, `-soft`, `-border`, `-text`): `squad` (turunan `--club-primary`), `club`, `facilities`, `objectives`, `events`, `world-tour`, `success`, `warning`, `danger`, `info`
- Peta JS: `CATEGORY_TONE_VARS` di `DesignSystem.tsx`

### Skala Radius (mengikuti `[data-vibe]`)
- `--r`: kontrol, tombol, input, baris (`10px` stadium / `4px` broadcast / `2px` classic / `8px` minimal)
- `--r2`: kartu standar (`14px` stadium / `6px` broadcast / `4px` classic / `10px` minimal)
- `--r3`: hero & modal/sheet (`20px` stadium / `10px` broadcast / `6px` classic / `14px` minimal)
- `--pill`: `9999px` (chip, toggle, avatar)

### Skala Jarak, Tipografi, Bayangan & Gerak
- Jarak: `--space-4` (`4px`), `--space-8` (`8px`), `--space-12` (`12px`), `--space-16` (`16px`), `--space-24` (`24px`), `--space-32` (`32px`)
- Tipografi: `--fs-xs` (`0.75rem`), `--fs-sm` (`0.875rem`), `--fs-base` (`1rem`), `--fs-lg` (`1.125rem`), `--fs-xl` (`1.25rem`), `--fs-2xl` (`1.5rem`), `--fs-3xl` (`1.875rem`); line-height `--lh-tight`, `--lh-snug`, `--lh-normal`
- Bayangan: `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--shadow-club-glow`
- Gerak: `--dur-fast` (`150ms`), `--dur-base` (`220ms`), `--dur-slow` (`320ms`), `--ease-out`, `--ease-snappy`, `--ease-hover` (otomatis direduksi saat `prefers-reduced-motion: reduce`)

### Interaksi Seragam (`.ds-interactive`)
- Hover: naik `4px` (`translate3d(0, -4px, 0)`), glow tint klub (`--shadow-club-glow`), durasi `150ms`
- Active: turun `1px` + `scale(0.985)`
- Fokus: ring fokus `2px` warna `--club-primary` (`:focus-visible`)

---

## 2. Komponen Bersama (`src/components/ui/DesignSystem.tsx`)

| Komponen | Kegunaan & Varian Utama |
| --- | --- |
| `Button` (`AppButton`) | `variant`: `'primary' \| 'neutral' \| 'outline' \| 'ghost' \| 'danger'`; `size`: `'md' \| 'sm' \| 'lg'`; `interactiveLift` opsional |
| `Card` | Latar tonal `tone="level2" \| "level3"`, garis aksen atas opsional `accentCategory`, `padding`, `interactive` / `onClick` |
| `KpiCard` | Kartu metrik dengan `label`, `numericValue`/`value`, `suffix`, `hint`, `icon` + `iconCategory`, `rightVisual`, `progress`, `footer`, `accentCategory` |
| `SectionHeader` | Judul seksi, `subtitle`, ikon bertint kategori, `badge`, `action`, `compact` |
| `Chip` / `Badge` (`StatusBadge`) | `Badge` untuk status pasif (`--r`/`pill`); `Chip` untuk tag/filter (`--pill`, `active`, `onClick`) |
| `Input` | Input standar dengan `label`, `hint`, `error`, `leftIcon`, `rightElement`, `size="sm" \| "md"` |
| `Toggle` | Switch aksesibel (`role="switch"`) dengan `checked`, `onChange`, `label`, `description`, `size="sm" \| "md"` |
| `Modal` (`ResponsiveModal`) & `Drawer` | Dialog responsif (`fullscreen` / `bottom-sheet` di mobile) & panel geser `side="left" \| "right" \| "bottom"` |
| `EmptyState` (`AppEmptyState`) | `variant="card"` (halaman penuh) atau `variant="inline"` (di dalam kartu seksi), `tone`: `'club' \| 'success' \| 'neutral'` |
| `Skeleton` (`AppSkeleton`), `WorkspaceSkeleton`, `ListSkeleton` | Placeholder shimmer yang menghormati `prefers-reduced-motion` |
| `ListRow` | Baris daftar bertonal level 3 dengan ikon kategori, `badge`, `meta`, `title`, `subtitle`, `action` atau `onClick` + `showArrow` |
| `PageHero` | Header halaman ringkas dengan `breadcrumbs`, `title`, `eyebrow`, `subtitle`, logo/ikon, pola jersey (`identity.heroPattern`: `pitch \| stripes \| diagonal \| plain`), dan watermark `clubName` |

---

## 3. Aturan Migrasi Halaman Berikutnya
1. Ganti nilai warna hex/Tailwind mentah dengan `var(--club-*)` atau `var(--cat-*)` / `CATEGORY_TONE_VARS`.
2. Ganti padding, radius, font-size, dan shadow lepas dengan token `--space-*`, `--r*`/`--pill`, `--fs-*`, dan `--shadow-*`.
3. Gunakan `PageHero`, `Card`, `KpiCard`, `SectionHeader`, `ListRow`, `Button`, `Badge`/`Chip`, `Input`, `Toggle`, `EmptyState`, dan `Modal`/`Drawer` dari `DesignSystem.tsx`.
4. Jangan ubah logika bisnis, struktur data Firestore, atau Identitas Klub.
