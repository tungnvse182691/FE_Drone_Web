import type { QueryClient } from '@tanstack/react-query'
import type { RoleCode } from '../types/enums'

export const CACHE_DB_NAME = 'roadguard-static-cache-v1'
export const CACHE_STORE_NAME = 'entries'
export const CACHE_SCHEMA_VERSION = 'v5.1'
export const STATIC_PERSIST_TTL_MS = 600_000
export const MAX_PERSIST_ENTRY_BYTES = 256 * 1024

/**
 * CHÍNH SÁCH DỮ LIỆU NGHỈ (Spec 17_10):
 * - CẤM TUYỆT ĐỐI (DENYLIST): token/session/CSRF, danh sách dự án nội bộ, hồ sơ công trình,
 *   ảnh chứng cứ hiện trường, báo cáo người dân, PII nhân sự, legal holds, audit trail,
 *   gói sửa chữa, kết quả AI detection.
 * - CHỈ CHO PHÉP (ALLOWLIST): danh mục tham chiếu tĩnh phi nhạy cảm (`ai-defect-type-catalog`).
 */
export const STATIC_PERSIST_ALLOWLIST = new Set<string>(['ai-defect-type-catalog'])

export interface PersistedStaticEntry {
  key: string
  schemaVersion: string
  resource: string
  userId: string
  role: string
  updatedAt: number
  expiresAt: number
  byteSize: number
  data: unknown
}

export interface VerifiedSessionContext {
  status: string
  isAuthenticated: boolean
  mustChangePassword?: boolean
  authEpoch: number
  user: { id: string; role: RoleCode | string } | null
}

export function shouldPurgeSessionCache(
  state: VerifiedSessionContext,
  previous: VerifiedSessionContext,
): boolean {
  if (state.authEpoch !== previous.authEpoch) return true
  if (previous.isAuthenticated && !state.isAuthenticated) return true
  const hadPreviousIdentity = Boolean(previous.isAuthenticated || previous.user?.id || previous.user?.role)
  if (!hadPreviousIdentity) return false
  return state.user?.id !== previous.user?.id || state.user?.role !== previous.user?.role
}

export function isPersistAllowedQueryKey(queryKey: readonly unknown[]): boolean {
  if (!Array.isArray(queryKey) || queryKey.length < 4) return false
  const [resource, , userId, role] = queryKey
  return (
    typeof resource === 'string' &&
    STATIC_PERSIST_ALLOWLIST.has(resource) &&
    typeof userId === 'string' &&
    userId.length > 0 &&
    typeof role === 'string' &&
    role.length > 0
  )
}

export function isSessionVerifiedForPersistence(
  session: VerifiedSessionContext | null | undefined,
): session is VerifiedSessionContext & { user: { id: string; role: string } } {
  return Boolean(
    session &&
      session.status === 'authenticated' &&
      session.isAuthenticated &&
      !session.mustChangePassword &&
      session.user?.id &&
      session.user?.role,
  )
}

function buildStorageKey(resource: string, userId: string, role: string): string {
  return `${CACHE_SCHEMA_VERSION}:${userId}:${role}:${resource}`
}

function isValidPersistedEntry(
  raw: unknown,
  userId: string,
  role: string,
  nowMs: number,
): raw is PersistedStaticEntry {
  if (!raw || typeof raw !== 'object') return false
  const entry = raw as Partial<PersistedStaticEntry>
  if (entry.schemaVersion !== CACHE_SCHEMA_VERSION) return false
  if (typeof entry.resource !== 'string' || !STATIC_PERSIST_ALLOWLIST.has(entry.resource)) return false
  if (entry.userId !== userId || entry.role !== role) return false
  if (typeof entry.updatedAt !== 'number' || typeof entry.expiresAt !== 'number') return false
  if (!Number.isFinite(entry.updatedAt) || !Number.isFinite(entry.expiresAt)) return false
  if (entry.expiresAt <= nowMs || entry.updatedAt > nowMs + 60_000) return false
  if (typeof entry.byteSize !== 'number' || entry.byteSize > MAX_PERSIST_ENTRY_BYTES) return false
  return entry.data !== undefined
}

function estimateJsonBytes(value: unknown): number | null {
  try {
    const serialized = JSON.stringify(value)
    if (typeof serialized !== 'string') return null
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(serialized).byteLength
    return serialized.length * 2
  } catch {
    return null
  }
}

export interface StaticPersistenceAdapter {
  getAll(): Promise<unknown[]>
  put(entry: PersistedStaticEntry): Promise<void>
  clear(): Promise<void>
}

export function createIndexedDbStaticAdapter(
  idbFactory: IDBFactory | undefined = typeof indexedDB !== 'undefined' ? indexedDB : undefined,
): StaticPersistenceAdapter | null {
  if (!idbFactory) return null

  const openDb = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      try {
        const req = idbFactory.open(CACHE_DB_NAME, 1)
        req.onupgradeneeded = () => {
          const db = req.result
          if (!db.objectStoreNames.contains(CACHE_STORE_NAME)) {
            db.createObjectStore(CACHE_STORE_NAME, { keyPath: 'key' })
          }
        }
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error || new Error('IndexedDB open error'))
      } catch (err) {
        reject(err)
      }
    })

  return {
    async getAll() {
      const db = await openDb()
      try {
        return await new Promise<unknown[]>((resolve, reject) => {
          const tx = db.transaction(CACHE_STORE_NAME, 'readonly')
          const store = tx.objectStore(CACHE_STORE_NAME)
          const req = store.getAll()
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : [])
          req.onerror = () => reject(req.error || new Error('IndexedDB read error'))
        })
      } finally {
        db.close()
      }
    },
    async put(entry: PersistedStaticEntry) {
      const db = await openDb()
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(CACHE_STORE_NAME, 'readwrite')
          const store = tx.objectStore(CACHE_STORE_NAME)
          const req = store.put(entry)
          req.onsuccess = () => resolve()
          req.onerror = () => reject(req.error || new Error('IndexedDB write error'))
        })
      } finally {
        db.close()
      }
    },
    async clear() {
      const db = await openDb()
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(CACHE_STORE_NAME, 'readwrite')
          const store = tx.objectStore(CACHE_STORE_NAME)
          const req = store.clear()
          req.onsuccess = () => resolve()
          req.onerror = () => reject(req.error || new Error('IndexedDB clear error'))
        })
      } finally {
        db.close()
      }
    },
  }
}

export async function purgePersistedStaticCache(
  adapter: StaticPersistenceAdapter | null = createIndexedDbStaticAdapter(),
): Promise<void> {
  if (!adapter) return
  try {
    await adapter.clear()
  } catch {
    if (typeof indexedDB !== 'undefined') {
      try {
        indexedDB.deleteDatabase(CACHE_DB_NAME)
      } catch {
        // Ignore restricted browser storage environment.
      }
    }
  }
}

export async function hydrateVerifiedStaticCache(
  queryClient: QueryClient,
  session: VerifiedSessionContext,
  adapter: StaticPersistenceAdapter | null = createIndexedDbStaticAdapter(),
  nowMs = Date.now(),
): Promise<number> {
  if (!adapter || !isSessionVerifiedForPersistence(session)) return 0
  try {
    const entries = await adapter.getAll()
    let restored = 0
    for (const raw of entries) {
      if (!isValidPersistedEntry(raw, session.user.id, String(session.user.role), nowMs)) continue
      const targetKey = [raw.resource, session.authEpoch, session.user.id, session.user.role] as const
      if (queryClient.getQueryData(targetKey) !== undefined) continue
      queryClient.setQueryData(targetKey, raw.data, { updatedAt: raw.updatedAt })
      restored++
    }
    return restored
  } catch {
    // Self-heal corrupted IndexedDB store without breaking runtime.
    await purgePersistedStaticCache(adapter)
    return 0
  }
}

export async function persistVerifiedStaticQuery(
  queryKey: readonly unknown[],
  data: unknown,
  updatedAt: number,
  session: VerifiedSessionContext,
  adapter: StaticPersistenceAdapter | null = createIndexedDbStaticAdapter(),
  nowMs = Date.now(),
): Promise<boolean> {
  if (!adapter || !isSessionVerifiedForPersistence(session)) return false
  if (!isPersistAllowedQueryKey(queryKey)) return false
  const [resource, keyEpoch, keyUserId, keyRole] = queryKey
  if (keyEpoch !== session.authEpoch || keyUserId !== session.user.id || keyRole !== session.user.role) {
    return false
  }
  const bytes = estimateJsonBytes(data)
  if (bytes === null || bytes > MAX_PERSIST_ENTRY_BYTES) return false
  const entry: PersistedStaticEntry = {
    key: buildStorageKey(String(resource), session.user.id, String(session.user.role)),
    schemaVersion: CACHE_SCHEMA_VERSION,
    resource: String(resource),
    userId: session.user.id,
    role: String(session.user.role),
    updatedAt: updatedAt > 0 ? updatedAt : nowMs,
    expiresAt: (updatedAt > 0 ? updatedAt : nowMs) + STATIC_PERSIST_TTL_MS,
    byteSize: bytes,
    data,
  }
  try {
    await adapter.put(entry)
    return true
  } catch {
    return false
  }
}

export function attachSelectiveStaticPersistence(
  queryClient: QueryClient,
  getSession: () => VerifiedSessionContext,
  adapter: StaticPersistenceAdapter | null = createIndexedDbStaticAdapter(),
): () => void {
  if (!adapter) return () => {}
  return queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated') return
    if (event.action.type === 'error') {
      const err = event.action.error as { response?: { status?: number } } | undefined
      const status = err?.response?.status
      if (status === 401 || status === 403) {
        void purgePersistedStaticCache(adapter)
      }
      return
    }
    if (event.action.type !== 'success') return
    if (!isPersistAllowedQueryKey(event.query.queryKey)) return
    const session = getSession()
    if (!isSessionVerifiedForPersistence(session)) return
    void persistVerifiedStaticQuery(
      event.query.queryKey,
      event.query.state.data,
      event.query.state.dataUpdatedAt,
      session,
      adapter,
    )
  })
}
