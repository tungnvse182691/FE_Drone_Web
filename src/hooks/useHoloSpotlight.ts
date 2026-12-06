import { useEffect } from 'react'

declare global {
  interface Window {
    RoadGuardHolo?: {
      updateCardPoint: (
        card: HTMLElement | null,
        mxPercent: number | string,
        myPercent: number | string,
      ) => void
    }
  }
}

/**
 * Lightweight compatibility hook for RoadGuardHolo.
 * Global document-level pointermove -> getBoundingClientRect() -> CSS var mutation was removed
 * because profiling showed forced layout & repaint overhead on hover/sweep interactions.
 */
export function useHoloSpotlight(): void {
  useEffect(() => {
    if (typeof window === 'undefined') return
    window.RoadGuardHolo = {
      updateCardPoint(card, mxPercent, myPercent) {
        if (!card) return
        const mx = typeof mxPercent === 'number' ? `${mxPercent.toFixed(1)}%` : String(mxPercent)
        const my = typeof myPercent === 'number' ? `${myPercent.toFixed(1)}%` : String(myPercent)
        card.style.setProperty('--mx', mx)
        card.style.setProperty('--my', my)
      },
    }
    return () => {
      delete window.RoadGuardHolo
    }
  }, [])
}
