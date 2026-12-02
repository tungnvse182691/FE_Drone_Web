import { apiClient } from '../client'

export async function readUploadPartUrl(uploadId: string, part: number, key: string, renewKey: () => string, active: () => void) {
  const request = (idempotencyKey: string) => apiClient.post<{
    parts: Array<{ partNumber: number; url: string; expiresAt: string }>
  }>(`/uploads/${uploadId}/part-urls`, { partNumbers: [part] }, {
    headers: { 'Idempotency-Key': idempotencyKey },
  })
  const { data } = await request(key).catch(error => {
    active()
    const problem = error?.response?.data
    if (error?.response?.status !== 409 || problem?.code !== 'upload_part_urls_expired' ||
        problem.renewalAllowed !== true || problem.uploadId !== uploadId ||
        !Array.isArray(problem.partNumbers) || problem.partNumbers.length !== 1 || problem.partNumbers[0] !== part) throw error
    return request(renewKey())
  })
  active()
  const lease = data.parts?.find(item => item.partNumber === part)
  if (!lease?.url || !Number.isFinite(Date.parse(lease.expiresAt)) || Date.parse(lease.expiresAt) <= Date.now()) {
    throw new Error('Liên kết tải đã hết hạn hoặc chưa hợp lệ. Chọn lại cùng tệp để tiếp tục phiên tải.')
  }
  return lease.url
}
