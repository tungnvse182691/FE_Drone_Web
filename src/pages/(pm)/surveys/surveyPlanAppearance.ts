export const surveyPlanPrimaryClass = 'border-[var(--accent-border)] [background:var(--cta-bg)] text-[var(--cta-fg)] enabled:hover:[background:var(--cta-hover-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 disabled:opacity-50'

export const surveyDetailLabel = (value?: string | null) => (({
  PASS: 'Đạt', PASSED: 'Đạt', FAIL: 'Không đạt', FAILED: 'Thất bại',
  MISSING: 'Chưa có dữ liệu', SUCCEEDED: 'Thành công', INGESTED: 'Đã tiếp nhận kết quả',
  QUEUED: 'Đang chờ', RUNNING: 'Đang xử lý', COMPLETED: 'Hoàn tất', CANCELLED: 'Đã hủy',
  VERIFIED: 'Đã xác minh', INTACT: 'Toàn vẹn', CORRUPT: 'Hỏng', AVAILABLE: 'Có dữ liệu',
  SURFACE: 'Mặt đường', LEFT_EDGE: 'Mép trái', RIGHT_EDGE: 'Mép phải',
  VIDEO_ANALYSIS: 'Phân tích video', DUPLICATE_MATCHING: 'Đối chiếu trùng lặp',
} as Record<string, string>)[value?.toUpperCase() || ''] || 'Chưa xác định')
