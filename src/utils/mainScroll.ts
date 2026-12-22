/**
 * Shared scroll helpers for RoadGuard's responsive App Shell.
 * - On desktop (>= 768px), `#main-content` is the sole vertical scroll container inside the viewport-locked shell.
 * - On mobile (< 768px), the document window scrolls naturally to avoid nested scroll traps.
 */
function getActiveMainScroller(): HTMLElement | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null
  const el = document.getElementById('main-content')
  if (!el) return null
  const overflowY = window.getComputedStyle(el).overflowY
  if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
    return el
  }
  return null
}

export function getMainScrollTop(): number {
  const scroller = getActiveMainScroller()
  if (scroller) return scroller.scrollTop
  if (typeof window !== 'undefined') return window.scrollY
  return 0
}

export function scrollMainTo(top: number, behavior: ScrollBehavior = 'auto'): void {
  const scroller = getActiveMainScroller()
  if (scroller) {
    scroller.scrollTo({ top, behavior })
  }
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top, behavior })
  }
}
