import React from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'

interface SystemControlHeaderProps {
  isSupervisor: boolean
}

export const SystemControlHeader: React.FC<SystemControlHeaderProps> = ({
  isSupervisor
}) => {
  const basePath = isSupervisor ? '/sup' : '/pm'
  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Trang chủ', to: `${basePath}/dashboard` },
        { label: 'Lưu trữ hồ sơ bảo hành' }
      ]}
      title="Lưu trữ & Phong tỏa pháp lý"
    />
  )
}
