import { apiClient } from '../client'
import { selectPm12Session } from '../pm12'
import { useAuthStore } from '../../store/authStore'
import { sourceVideoService, SOURCE_VIDEO_PURPOSE } from './sourceVideoService'
import { flightId } from './pm12FlightService'

async function verifyFile(id: string, version: string, mime: RegExp, signal: AbortSignal) {
  if (!flightId(id) || !version) throw new Error('Thiếu phiên bản tệp đã ghim.')
  const { data } = await apiClient.get<{ id: string; version: string; status: string; mediaType: string }>('/files/' + id, { signal })
  if (data?.id !== id || data.version !== version || data.status !== 'VERIFIED' || !mime.test(data.mediaType)) {
    throw new Error('Tệp đã thay đổi hoặc chưa xác minh được đúng phiên bản.')
  }
}

export function verifyFlightCandidateFiles(
  frameId: string, frameVersion: string, videoId: string, videoVersion: string, signal: AbortSignal,
) {
  return Promise.all([
    verifyFile(frameId, frameVersion, /^image\/(jpeg|png|webp)$/i, signal),
    verifyFile(videoId, videoVersion, /^video\/mp4$/i, signal),
  ])
}

export async function readFlightClip(fileId: string, signal: AbortSignal, version?: string) {
  const session = selectPm12Session(useAuthStore.getState())
  const assertCurrent = () => {
    signal.throwIfAborted()
    const current = selectPm12Session(useAuthStore.getState())
    if (!session || !current || session.some((value, index) => value !== current[index])) {
      throw new Error('Phiên đã thay đổi; bỏ kết quả.')
    }
  }
  assertCurrent()
  if (version) await verifyFile(fileId, version, /^video\/mp4$/i, signal)
  assertCurrent()
  const ref = { fileId, purpose: SOURCE_VIDEO_PURPOSE }
  for (let attempt = 0; attempt < 2; attempt++) {
    const preview = await sourceVideoService.openPreview(ref, signal)
    assertCurrent()
    if (preview.status !== 'READY') return preview

    // openPreview validates the content path against this file. Resolve it on the API origin.
    const api = new URL(apiClient.defaults.baseURL || '/api/v1', window.location.origin)
    const url = new URL(preview.stream.url, api.origin).href
    const options = {
      credentials: 'include', cache: 'no-store', redirect: 'error', headers: { Range: 'bytes=0-0' }, signal,
    } as const
    let response = await fetch(url, options)
    if (response.status === 401) {
      await response.body?.cancel().catch(() => {})
      assertCurrent()
      await useAuthStore.getState().recoverSession()
      assertCurrent()
      response = await fetch(url, options)
    }
    try {
      assertCurrent()
      // A cross-origin 206 can expose Content-Length but hide Content-Range.
      // Only accept a one-byte probe of the validated preview in that case.
      const range = response.headers.get('Content-Range')
      const validProbe = range === null
        ? response.type === 'cors' && response.headers.get('Content-Length') === '1'
        : /^bytes 0-0\/[1-9]\d*$/i.test(range)
      if (response.status === 206 && /^video\/mp4(?:;|$)/i.test(response.headers.get('Content-Type') ?? '') && validProbe) {
        if (version) await verifyFile(fileId, version, /^video\/mp4$/i, signal)
        assertCurrent()
        return { status: 'READY' as const, stream: { ...preview.stream, url } }
      }
      if (attempt === 0 && (response.status === 416 || (response.status === 409 &&
          (await response.json().catch(() => null))?.code === 'preview_not_ready'))) {
        assertCurrent()
        continue
      }
      throw new Error(`Không đọc được nội dung bản xem nhanh (HTTP ${response.status}).`)
    } finally {
      await response.body?.cancel().catch(() => {})
    }
  }
  throw new Error('Chưa mở được bản xem nhanh.')
}

export async function retryFlightClip(fileId: string, signal: AbortSignal) {
  await sourceVideoService.openPreview({ fileId, purpose: SOURCE_VIDEO_PURPOSE }, signal, true)
}

export async function readFlightFrame(fileId: string, version: string, signal: AbortSignal) {
  await verifyFile(fileId, version, /^image\/(jpeg|png|webp)$/i, signal)
  const { data } = await apiClient.get<Blob>('/files/' + fileId + '/content', { responseType: 'blob', signal })
  if (!/^image\/(jpeg|png|webp)$/i.test(data.type)) throw new Error('Tệp trả về không phải ảnh khung hình.')
  await verifyFile(fileId, version, /^image\/(jpeg|png|webp)$/i, signal)
  return data
}
