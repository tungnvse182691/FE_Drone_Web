import React from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'

interface SystemControlHeaderProps {
  isSupervisor: boolean
  activeTab: 'catalog' | 'retention'
}

export const SystemControlHeader: React.FC<SystemControlHeaderProps> = ({
  isSupervisor, activeTab
}) => {
  const basePath = isSupervisor ? '/sup' : '/pm'
  const title = activeTab === 'catalog' ? 'Danh mục lỗi' : 'Lưu trữ hồ sơ'
  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Trang chủ', to: `${basePath}/dashboard` },
        { label: title }
      ]}
      title={title}
    />
  )
}
