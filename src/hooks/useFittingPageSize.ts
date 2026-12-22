import { useLayoutEffect, useState, type RefObject } from 'react'

const STACKED_PAGE_SIZE = 8

export function useFittingPageSize(
  listRef: RefObject<HTMLElement | null>, rowRem: number, gapRem = 0,
) {
  const [pageSize, setPageSize] = useState(STACKED_PAGE_SIZE)

  useLayoutEffect(() => {
    const list = listRef.current
    if (!list || typeof ResizeObserver === 'undefined') return
    function measure() {
      if (!list) return
      if (getComputedStyle(list).contain !== 'size') {
        setPageSize(STACKED_PAGE_SIZE)
        return
      }
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
      const rows = Math.floor((list.clientHeight / rem + gapRem) / (rowRem + gapRem))
      setPageSize(Math.max(1, rows))
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    return () => observer.disconnect()
  }, [listRef, rowRem, gapRem])

  return pageSize
}
