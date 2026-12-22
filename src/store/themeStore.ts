import { create } from 'zustand'

export type ThemeMode = 'dark' | 'light'

export interface ThemeTransitionOrigin {
  x: number
  y: number
}

const THEME_STORAGE_KEY = 'roadguard.theme'
const RIPPLE_DURATION_MS = 520
const RIPPLE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

let activeTransition: { skipTransition?: () => void } | null = null

function readInitialTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'dark' || stored === 'light') return stored
  } catch {
    // Restricted storage falls back to default dark orange hologram theme.
  }
  return 'dark'
}

export function applyDocumentTheme(theme: ThemeMode) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.setAttribute('data-theme', theme)
  root.setAttribute('data-accent', 'orange')
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme
}

export function themeOriginFromEvent(
  event?: { clientX?: number; clientY?: number; currentTarget?: EventTarget | null } | null,
): ThemeTransitionOrigin | undefined {
  if (!event) return undefined
  if (typeof event.clientX === 'number' && typeof event.clientY === 'number' && (event.clientX !== 0 || event.clientY !== 0)) {
    return { x: event.clientX, y: event.clientY }
  }
  const el = event.currentTarget as HTMLElement | null | undefined
  if (el && typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }
  return undefined
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function runRadialThemeTransition(
  nextTheme: ThemeMode,
  commit: () => void,
  origin?: ThemeTransitionOrigin,
) {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    commit()
    return
  }
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => {
      ready: Promise<void>
      finished: Promise<void>
      skipTransition?: () => void
    }
  }
  if (typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
    commit()
    return
  }

  // Cancel any in-flight transition cleanly when the user clicks rapidly.
  try {
    activeTransition?.skipTransition?.()
  } catch {
    // Ignore already-finished transition.
  }

  const x = origin?.x ?? Math.max(0, window.innerWidth - 120)
  const y = origin?.y ?? 28
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  )

  const root = document.documentElement
  root.classList.add('rg-theme-transitioning')
  root.setAttribute('data-theme-transition', nextTheme)

  let transition: ReturnType<NonNullable<typeof doc.startViewTransition>>
  try {
    transition = doc.startViewTransition(() => {
      commit()
    })
    activeTransition = transition
  } catch {
    root.classList.remove('rg-theme-transitioning')
    root.removeAttribute('data-theme-transition')
    commit()
    return
  }

  void transition.ready
    .then(() => {
      if (typeof root.animate !== 'function') return
      root.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${maxRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: RIPPLE_DURATION_MS,
          easing: RIPPLE_EASING,
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
    .catch(() => {
      // Transition skipped or aborted cleanly.
    })

  void transition.finished.finally(() => {
    if (activeTransition === transition) activeTransition = null
    root.classList.remove('rg-theme-transitioning')
    root.removeAttribute('data-theme-transition')
  })
}

interface ThemeState {
  theme: ThemeMode
  setTheme: (theme: ThemeMode, origin?: ThemeTransitionOrigin) => void
  toggleTheme: (origin?: ThemeTransitionOrigin) => void
}

const initialTheme = typeof window !== 'undefined' ? readInitialTheme() : 'dark'
if (typeof document !== 'undefined') applyDocumentTheme(initialTheme)

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: initialTheme,
  setTheme: (theme, origin) => {
    const commit = () => {
      applyDocumentTheme(theme)
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme)
      } catch {
        // Ignore storage errors in restricted contexts.
      }
      set({ theme })
    }
    if (get().theme === theme) {
      commit()
      return
    }
    runRadialThemeTransition(theme, commit, origin)
  },
  toggleTheme: (origin) => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark'
    get().setTheme(next, origin)
  },
}))
