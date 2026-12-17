import { ImageOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { selectPm12Session, type Pm12Session } from '../../api/pm12'
import { crewTaskService, type CrewResultPhoto } from '../../api/services/crewTaskService'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'

export function CrewPreview({ projectId, evidence }: {
  projectId: string
  evidence?: CrewResultPhoto | null
}) {
  const session = useAuthStore(useShallow(selectPm12Session))
  const scope = session && (session[2] === RoleCode.PROJECT_MANAGER || session[2] === RoleCode.SUPERVISOR)
    && projectId && evidence?.fileId && evidence.sourceId
    ? JSON.stringify([session, projectId, evidence.fileId, evidence.sourceId])
    : null

  return <CrewThumbnail key={scope} projectId={projectId} evidence={scope ? evidence : null} session={scope ? session : null} />
}

function CrewThumbnail({ projectId, evidence, session }: {
  projectId: string; evidence?: CrewResultPhoto | null; session: Pm12Session | null
}) {
  const trigger = useRef<HTMLSpanElement>(null)
  const [url, setUrl] = useState<string>()
  const fileId = evidence?.fileId
  const sourceId = evidence?.sourceId

  useEffect(() => {
    const element = trigger.current
    if (!element || !fileId || !sourceId || !session) return
    const isCurrentSession = () => {
      const current = selectPm12Session(useAuthStore.getState())
      return current?.every((value, index) => value === session[index])
    }
    if (!isCurrentSession()) return
    const controller = new AbortController()
    const { signal } = controller
    let objectUrl: string | undefined
    const clear = () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
    const unsubscribe = useAuthStore.subscribe(() => {
      if (!isCurrentSession()) {
        clear()
        setUrl(undefined)
      }
    })
    const load = async () => {
      if (signal.aborted || !isCurrentSession()) return
      try {
        const image = await crewTaskService.resultPhoto(projectId, { fileId, sourceId }, true, signal)
        if (signal.aborted || !isCurrentSession()) return
        objectUrl = URL.createObjectURL(image)
        setUrl(objectUrl)
      } catch {
        if (!signal.aborted) setUrl(undefined)
      }
    }
    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return
        observer?.disconnect()
        void load()
      })
      : null
    if (observer) observer.observe(element)
    else void load()
    return () => {
      observer?.disconnect()
      unsubscribe()
      clear()
    }
  }, [projectId, fileId, sourceId, session])

  return <span ref={trigger} aria-hidden="true"
    className="inline-grid h-10 w-14 shrink-0 place-items-center overflow-hidden rounded-md border align-middle"
    style={{ background: 'var(--soft)', borderColor: 'var(--line)', color: 'var(--muted)' }}>
    {url ? <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain"
      onError={() => {
        URL.revokeObjectURL(url)
        setUrl(undefined)
      }} /> : <ImageOff size={16} />}
  </span>
}
