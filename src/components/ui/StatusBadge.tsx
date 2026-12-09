import React from 'react'
import { SEVERITY_LABEL } from '../../utils/severity'
import { Severity } from '../../types/enums'

export interface StatusBadgeProps {
  status: string
  label?: string
  className?: string
}

const STATUS_TONE: Record<string, string> = {
  // Neutral
  LOW: 'rg-badge-neutral',
  DRAFT: 'rg-badge-neutral',
  SUSPENDED: 'rg-badge-neutral line-through',

  // Info (Discovery & Planning)
  OPEN: 'rg-badge-info',
  UPLOADED: 'rg-badge-info',
  REQUEST_EVIDENCE: 'rg-badge-info',
  PENDING_INSPECTION: 'rg-badge-info',
  PLANNED: 'rg-badge-info',
  APPROVAL_TRACK: 'rg-badge-info',
  FAST_TRACK: 'rg-badge-info',

  // Accent (Active Work & High Priority)
  HIGH: 'rg-badge-accent',
  ASSIGNED: 'rg-badge-accent',
  IN_PROGRESS: 'rg-badge-accent',
  DISPATCHED: 'rg-badge-accent',
  IN_FLIGHT: 'rg-badge-accent',
  PROCESSING: 'rg-badge-accent',

  // Warning (Waiting Review)
  MEDIUM: 'rg-badge-warning',
  VERIFIED: 'rg-badge-warning',
  PENDING_APPROVAL: 'rg-badge-warning',
  PENDING: 'rg-badge-warning',
  SUBMITTED: 'rg-badge-warning',
  INVITED: 'rg-badge-warning',

  // Success (Completed & Verified)
  RESOLVED: 'rg-badge-success',
  CLOSED: 'rg-badge-success',
  COMPLETED: 'rg-badge-success',
  PASSED: 'rg-badge-success',
  APPROVED: 'rg-badge-success font-medium',
  DECIDED: 'rg-badge-success font-medium',
  ACTIVE: 'rg-badge-success',

  // Danger (Critical & Blocked)
  CRITICAL: 'rg-badge-danger font-semibold',
  REJECTED: 'rg-badge-danger',
  REVISION_REQUIRED: 'rg-badge-danger',
  REVISION_REQUIRED_WORK: 'rg-badge-danger',
  REQUEST_RECONSIDER: 'rg-badge-danger',
  DIRECT_DISPATCH: 'rg-badge-danger',
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, className = '' }) => {
  const getBadgeStyle = (val: string) => STATUS_TONE[val] || 'rg-badge-neutral'

  const getReadableLabel = (val: string) => {
    if (label) return label
    switch (val) {
      // Defect Status
      case 'OPEN': return 'Mới phát hiện'
      case 'VERIFIED': return 'Đã thẩm định'
      case 'REJECTED': return 'Từ chối'
      case 'RESOLVED': return 'Đã xử lý'
      case 'CLOSED': return 'Đã đóng'

      // Severity
      case 'CRITICAL': return SEVERITY_LABEL[Severity.CRITICAL]
      case 'HIGH': return SEVERITY_LABEL[Severity.HIGH]
      case 'MEDIUM': return SEVERITY_LABEL[Severity.MEDIUM]
      case 'LOW': return SEVERITY_LABEL[Severity.LOW]
      case 'UNKNOWN': return 'Chưa phân loại'

      // Defect Types
      case 'POTHOLE': return 'Ổ gà'
      case 'LONGITUDINAL_CRACK': return 'Nứt dọc'
      case 'TRANSVERSE_CRACK': return 'Nứt ngang'
      case 'ALLIGATOR_CRACK': return 'Nứt rạn da cá sấu'
      case 'RUTTING': return 'Lún vệt bánh xe'
      case 'RAVELING': return 'Bong bật cốt liệu'

      // RepairBatchStatus
      case 'DRAFT': return 'Bản nháp'
      case 'PENDING_APPROVAL':
      case 'PENDING':
        return 'Chờ phê duyệt'
      case 'SUBMITTED':
        return 'Đã gửi'
      case 'APPROVED':
      case 'DECIDED':
        return 'Đã duyệt'
      case 'REVISION_REQUIRED': return 'Yêu cầu sửa đổi'
      case 'REVISION_REQUIRED_WORK': return 'Yêu cầu làm lại'
      case 'REQUEST_EVIDENCE': return 'Yêu cầu bổ sung minh chứng'
      case 'REQUEST_RECONSIDER': return 'Xem xét lại phương án'
      case 'ASSIGNED':
      case 'DISPATCHED':
        return 'Đã giao việc'
      case 'IN_PROGRESS':
        return 'Đang thi công'
      case 'PENDING_INSPECTION': return 'Chờ nghiệm thu'
      case 'COMPLETED': return 'Đã hoàn thành'
      case 'PASSED': return 'Nghiệm thu đạt'

      // Survey Status
      case 'PLANNED': return 'Lên kế hoạch'
      case 'IN_FLIGHT': return 'Đang bay'
      case 'UPLOADED': return 'Đã tải ảnh lên'
      case 'PROCESSING': return 'Đang xử lý AI'

      // User Accounts
      case 'ACTIVE': return 'Đang hoạt động'
      case 'SUSPENDED': return 'Đã tạm khóa'
      case 'INVITED': return 'Chờ kích hoạt'

      // Tracks
      case 'APPROVAL_TRACK': return 'Quy trình phê duyệt tiêu chuẩn'
      case 'FAST_TRACK': return 'Xử lý cấp bách'
      case 'DIRECT_DISPATCH': return 'Điều phối trực tiếp'

      default: return val
    }
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getBadgeStyle(
        status
      )} ${className}`}
    >
      {getReadableLabel(status)}
    </span>
  )
}
