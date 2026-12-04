import React from 'react'
import { AiProcessingIndicator } from '../../../components/ui/StateBlocks'

interface AsyncValidationJobBannerProps {
  valProgress: number
  onCancel: () => void
}

export const AsyncValidationJobBanner: React.FC<AsyncValidationJobBannerProps> = ({
  valProgress,
  onCancel
}) => {
  void valProgress
  return (
    <AiProcessingIndicator
      title="Đang chạy kiểm nghiệm đối soát nền"
      description="Hệ thống đang đối chiếu mẫu thực địa và kết quả mô hình AI theo dữ liệu máy chủ."
      onCancel={onCancel}
      cancelLabel="Hủy tiến trình"
    />
  )
}
