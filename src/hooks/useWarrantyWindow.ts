import { useEffect, useState } from 'react'
import { readProjectWarrantyWindow } from '../api/services/projectServerFacts'
import { useAuthStore } from '../store/authStore'
import type { WarrantyWindow } from '../utils/warrantyDeadline'

/** Đọc thời hạn bảo hành thật của dự án (work-package.warranties). Đổi dự án → bỏ kết quả cũ. */
export function useWarrantyWindow(projectId?: string): WarrantyWindow {
  const epoch = useAuthStore(state => state.authEpoch)
  const [state, setState] = useState<{ projectId: string; epoch: number; w: WarrantyWindow } | null>(null)
  useEffect(() => {
    if (!projectId) return
    const controller = new AbortController()
    readProjectWarrantyWindow(projectId, controller.signal).then(w => {
      if (!controller.signal.aborted) setState({ projectId, epoch, w })
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setState({ projectId, epoch, w: { status: 'unknown', note: error instanceof Error ? error.message : undefined } })
    })
    return () => controller.abort()
  }, [projectId, epoch])
  if (!projectId) return { status: 'idle' }
  return state?.projectId === projectId && state.epoch === epoch ? state.w : { status: 'loading' }
}
