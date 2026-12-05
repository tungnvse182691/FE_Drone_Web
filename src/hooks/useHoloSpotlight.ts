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

export function useHoloSpotlight(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let rafId = 0
    let pendingCard: HTMLElement | null = null
    let pendingX = 0
    let pendingY = 0

    const isReducedMotion = () =>
      document.documentElement.getAttribute('data-reduced-motion') === 'true' ||
      reducedMotionQuery.matches

    const flushSpotlight = () => {
      rafId = 0
      const card = pendingCard
      pendingCard = null
      if (!card || !card.isConnected || isReducedMotion()) return

      const rect = card.getBoundingClientRect()
      if (!rect.width || !rect.height) return

      const mx = `${(((pendingX - rect.left) / rect.width) * 100).toFixed(1)}%`
      const my = `${(((pendingY - rect.top) / rect.height) * 100).toFixed(1)}%`

      card.style.setProperty('--mx', mx)
      card.style.setProperty('--my', my)

      if (card.hasAttribute('data-holo-readout')) {
        window.dispatchEvent(
          new CustomEvent('roadguard:holo-pointer', {
            detail: { mx, my, id: card.id || card.getAttribute('data-holo-id') || '' },
          }),
        )
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || isReducedMotion()) return
      const target = e.target
      if (!(target instanceof Element)) return
      if (target.closest('.rg-table-wrap, table, [data-sidebar="menu-button"], [data-sidebar="menu-sub-button"]')) return
      const card = target.closest<HTMLElement>(
        '.rg-holo-card, .rg-holo-interactive, .rg-holo-surface, .rg-topbar-holo, .rg-solar-focal',
      )
      if (!card || card.closest('.rg-table-wrap, table')) return

      pendingCard = card
      pendingX = e.clientX
      pendingY = e.clientY
      if (!rafId) {
        rafId = window.requestAnimationFrame(flushSpotlight)
      }
    }

    document.addEventListener('pointermove', onPointerMove, { passive: true })

    window.RoadGuardHolo = {
      updateCardPoint(card, mxPercent, myPercent) {
        if (!card || isReducedMotion()) return
        const mx = typeof mxPercent === 'number' ? `${mxPercent.toFixed(1)}%` : String(mxPercent)
        const my = typeof myPercent === 'number' ? `${myPercent.toFixed(1)}%` : String(myPercent)
        card.style.setProperty('--mx', mx)
        card.style.setProperty('--my', my)
        if (card.hasAttribute('data-holo-readout')) {
          window.dispatchEvent(
            new CustomEvent('roadguard:holo-pointer', {
              detail: { mx, my, id: card.id || card.getAttribute('data-holo-id') || '' },
            }),
          )
        }
      },
    }

    return () => {
      document.removeEventListener('pointermove', onPointerMove)
      if (rafId) window.cancelAnimationFrame(rafId)
      delete window.RoadGuardHolo
    }
  }, [])
}
