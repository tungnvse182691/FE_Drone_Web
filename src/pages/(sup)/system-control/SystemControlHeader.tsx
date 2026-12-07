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
      title={isSupervisor ? 'Quản trị lưu trữ & Phong tỏa pháp lý' : 'Lưu trữ bảo hành & Phong tỏa pháp lý'}
      badge={
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/15 text-orange-400 text-xs font-semibold border border-orange-500/30">
          <span className="material-symbols-outlined text-[15px]">
            {isSupervisor ? 'admin_panel_settings' : 'engineering'}
          </span>
          <span>
            {isSupervisor
              ? 'Giám sát: Phong tỏa & cơ sở lưu trữ'
              : 'Chỉ huy trưởng: Theo dõi lưu trữ'}
          </span>
        </span>
      }
    />
  )
}
