// Giải thích trạng thái, phân loại và `inventoryReasonCodes` / `reasonCodes` của retention theo handoff BE
// (deploy/fe-handoff/ASSIGN-RETENTION-FIELD.md mục 3). `inventoryComplete` do BE tự tổng hợp; FE không có nút ép "đầy đủ".
// Mã không có trong bảng vẫn giữ nguyên mã gốc trong vùng kỹ thuật, không đoán nghĩa.
interface Reason { text: string; owner: string }

const EVALUATION_STATUS_LABELS: Record<string, string> = {
  COMPLETE: 'Đã hoàn tất đánh giá',
  COMPLETED: 'Đã hoàn tất đánh giá',
  PENDING: 'Đang chờ đánh giá',
  RUNNING: 'Đang đánh giá',
  IN_PROGRESS: 'Đang đánh giá',
  FAILED: 'Đánh giá thất bại',
}

const ELIGIBILITY_LABELS: Record<string, string> = {
  WAITING_RETENTION_BASIS: 'Chờ xác nhận căn cứ lưu trữ',
  RETAINED: 'Đang trong thời hạn lưu trữ',
  HELD: 'Đang phong tỏa pháp lý',
  LEGAL_HOLD: 'Đang phong tỏa pháp lý',
  ELIGIBLE: 'Đủ điều kiện xem xét xử lý lưu trữ',
  ELIGIBLE_FOR_DISPOSAL: 'Đủ điều kiện xem xét xử lý lưu trữ',
  NOT_ELIGIBLE: 'Chưa đủ điều kiện giải phóng lưu trữ',
}

const CLASSIFICATION_LABELS: Record<string, string> = {
  EVIDENCE: 'Tệp bằng chứng',
  HANDOVER: 'Biên bản bàn giao',
  SURVEY: 'Dữ liệu khảo sát',
  EXPORT: 'Hồ sơ xuất bản',
  DOCUMENT: 'Tài liệu dự án',
  UNCLASSIFIED: 'Chưa phân loại',
}

export function retentionEvalStatusLabel(code?: string | null): string {
  const key = (code || '').toUpperCase()
  return EVALUATION_STATUS_LABELS[key] || code || 'Chưa xác định'
}

export function retentionEligibilityLabel(code?: string | null): string {
  const key = (code || '').toUpperCase()
  return ELIGIBILITY_LABELS[key] || code || 'Chưa xác định'
}

export function retentionClassificationLabel(code?: string | null): string {
  const key = (code || '').toUpperCase()
  return CLASSIFICATION_LABELS[key] || code || 'Chưa phân loại'
}

const EXACT: Record<string, Reason> = {
  BASIS_UNCONFIRMED: { text: 'Căn cứ lưu trữ chưa được xác nhận', owner: 'Giám sát mở chi tiết tệp để xác nhận căn cứ lưu trữ' },
  BASIS_STALE: { text: 'Căn cứ lưu trữ cần được cập nhật lại do dữ liệu nghĩa vụ đã thay đổi', owner: 'Giám sát kiểm tra và xác nhận lại căn cứ lưu trữ' },
  HOLD_ACTIVE: { text: 'Tệp đang được bảo vệ bởi lệnh phong tỏa pháp lý', owner: 'Chỉ giải tỏa khi có quyết định pháp lý hợp lệ' },
  WITHIN_RETENTION_PERIOD: { text: 'Tệp vẫn đang trong thời hạn lưu trữ bắt buộc', owner: 'Tiếp tục lưu trữ theo chính sách hiện hành' },
  LEGACY_DATASET_MANIFEST_UNRESOLVED: { text: 'Manifest dataset lịch sử không đọc được hoặc fileId sai/trùng/thiếu', owner: 'BE / chủ dữ liệu xác minh nguồn lịch sử' },
  OBLIGATION_SCOPE_UNRESOLVED: { text: 'Tệp chưa gắn dự án/nghĩa vụ rõ ràng', owner: 'Hoàn thiện liên kết nguồn bằng workflow thật (triage/link Report, đính kèm biên bản bàn giao)' },
  WARRANTY_OBLIGATION_MISSING: { text: 'Dự án được tham chiếu chưa có bảo hành để tính thời hạn lưu trữ', owner: 'Giám sát tạo bảo hành ở thẻ Bảo hành của trang Tổng quan dự án (không dùng căn cứ lưu trữ thay bảo hành)' },
  WARRANTY_OBLIGATION_UNRESOLVED: { text: 'Bảo hành thiếu ngày, ngày kết thúc trước ngày bắt đầu, hoặc phạm vi chưa xác định', owner: 'Chủ dữ liệu xác minh hồ sơ bảo hành' },
  LIFECYCLE_EVIDENCE_PROVENANCE_UNRESOLVED: { text: 'Checksum minh chứng vòng đời không còn khớp tệp', owner: 'BE / chủ dữ liệu điều tra' },
  PAVEMENT_SOURCE_CONTENT_VERSION_UNRESOLVED: { text: 'Nội dung/phiên bản nguồn mặt đường không khớp', owner: 'BE / chủ dữ liệu đối chiếu bố trí đã công bố' },
  EXPORT_COMPLETION_UNRESOLVED: { text: 'Bản xuất hồ sơ chưa có xác nhận hoàn tất', owner: 'Kiểm tra trạng thái/worker xuất hồ sơ' },
  OTHER_SCOPE_OBLIGATIONS: { text: 'Tệp có tham chiếu từ dự án khác', owner: 'Giám sát đối chiếu toàn bộ nghĩa vụ; không làm mất tham chiếu chéo dự án' },
}

const PATTERNS: Array<[RegExp, Reason]> = [
  [/_REFERENCE_INVENTORY_UNAVAILABLE$/, { text: 'Thiếu nguồn kiểm kê tham chiếu phía BE', owner: 'BE kiểm tra bộ đọc kiểm kê (FE không có API đặt trạng thái đầy đủ)' }],
  [/_INVENTORY_INCOMPLETE$/, { text: 'Một bộ đọc kiểm kê tự báo chưa đầy đủ', owner: 'BE đối chiếu các mã chi tiết kèm theo' }],
  [/_PROVENANCE_UNRESOLVED$/, { text: 'Nguồn gốc bằng chứng (phiên/nhiệm vụ/bản nộp/sửa chữa) thiếu hoặc sai', owner: 'BE kiểm tra tham chiếu cụ thể; nghiệp vụ dùng đúng quy trình FIELD/sửa chữa/tải lên' }],
]

export function describeRetentionReason(code: string): { code: string; text: string; owner: string } | { code: string; text: null; owner: null } {
  const hit = EXACT[code] || PATTERNS.find(([re]) => re.test(code))?.[1]
  return hit ? { code, text: hit.text, owner: hit.owner } : { code, text: null, owner: null }
}
