/**
 * Design Tokens — Single Source of Truth (RoadGuard V2.1: Holographic Infrastructure OS — Obsidian Hybrid)
 * Đồng bộ 1:1 với CSS custom properties trong src/components/arc/foundation.css
 */

export const colors = {
  primary: '#F97316',
  primaryDark: '#EA580C',
  primaryInk: '#B53808',
  primarySoft: '#FFF7ED',
  brandGold: '#F97316',
  secondary: '#453027',
  neutral: '#171310',
  canvas: '#EFECE6',
  surface: '#FFFFFF',
  surfaceAlt: '#F7F4EF',
  surfaceMuted: '#E6E0D7',
  onPrimary: '#FFFFFF',
  onSurface: '#171310',
  textSecondary: '#4D453E',
  textMuted: '#665D55',
  border: '#E6DDD5',
  darkCanvas: '#0E0C0D',
  darkSurface: '#1C1819',
  darkBronze: '#453027',
  darkSilver: '#BDB5AE',
  obsidianRail: '#181411',
  obsidianRailDark: '#121011',
  ctaLight: '#CA4409',
  ctaDark: '#F97316',
  ctaDarkInk: '#14100D',
  success: '#146C35',
  warning: '#9A4106',
  error: '#B41538',
  info: '#075985',
} as const

export const semanticVars = {
  canvas: 'var(--background)',
  surface: 'var(--surface)',
  surfaceRaised: 'var(--surface-raised)',
  surfaceSubtle: 'var(--surface-subtle)',
  glassBg: 'var(--glass-bg)',
  glassBorder: 'var(--glass-border)',
  foreground: 'var(--foreground)',
  textSecondary: 'var(--text-secondary)',
  textMuted: 'var(--text-muted)',
  accent: 'var(--accent)',
  accentStrong: 'var(--accent-strong)',
  accentInk: 'var(--accent-ink)',
  ctaBg: 'var(--cta-bg)',
  ctaFg: 'var(--cta-fg)',
  sidebarBg: 'var(--sidebar-background)',
  sidebarFg: 'var(--sidebar-foreground)',
  sidebarMuted: 'var(--sidebar-muted)',
  sidebarAccent: 'var(--sidebar-accent)',
  sidebarAccentFg: 'var(--sidebar-accent-foreground)',
  sidebarBorder: 'var(--sidebar-border)',
} as const

export const typography = {
  fontSans: "'Be Vietnam Pro', 'Roboto', system-ui, -apple-system, sans-serif",
  fontHeadline: "'Be Vietnam Pro', 'Roboto', system-ui, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
} as const

export const radii = {
  control: 'var(--radius-control)',
  panel: 'var(--radius-panel)',
  surface: 'var(--radius-surface)',
  pill: 'var(--radius-pill)',
} as const

export const motion = {
  durationFast: 'var(--duration-fast)',
  durationStandard: 'var(--duration-standard)',
  durationConsidered: 'var(--duration-considered)',
  easeStandard: 'var(--ease-standard)',
  easeEnter: 'var(--ease-enter)',
} as const
