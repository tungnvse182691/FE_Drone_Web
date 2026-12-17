import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function CrewListPosition({ detail, children }: { detail: boolean; children: ReactNode }) {
  const region = useRef<HTMLDivElement>(null)
  const position = useRef<{ id: string; y: number; ledgerTop: number } | null>(null)

  useLayoutEffect(() => {
    const container = region.current
    if (!container) return
    if (detail) {
      container.focus({ preventScroll: true })
      window.scrollTo(0, 0)
      return
    }

    const saved = position.current
    if (!saved) return
    const restore = () => {
      const trigger = document.getElementById(saved.id)
      if (!trigger || !container.contains(trigger)) return false
      if (document.activeElement === document.body || document.activeElement === container) {
        const ledger = trigger.closest('.crew-ledger')
        if (ledger) ledger.scrollTop = saved.ledgerTop
        trigger.focus({ preventScroll: true })
        window.scrollTo(0, saved.y)
      }
      position.current = null
      return true
    }
    if (restore()) return
    const observer = new MutationObserver(() => {
      if (restore()) observer.disconnect()
    })
    observer.observe(container, { childList: true, subtree: true })
    const stop = window.setTimeout(() => {
      observer.disconnect()
      if (position.current !== saved) return
      position.current = null
      if (document.activeElement === document.body) container.focus({ preventScroll: true })
    }, 2000)
    return () => {
      observer.disconnect()
      window.clearTimeout(stop)
      if (position.current === saved) position.current = null
    }
  }, [detail])

  return <div className="stack" tabIndex={-1} ref={region} onClickCapture={event => {
    if (detail || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const link = event.target instanceof Element ? event.target.closest('[data-crew-record]') : null
    if (link?.id) position.current = { id: link.id, y: window.scrollY, ledgerTop: link.closest('.crew-ledger')?.scrollTop ?? 0 }
  }}>
    {children}
  </div>
}
