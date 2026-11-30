import React from 'react'
import { Icon } from '../../../components/ui/Icon'

interface SurveyHeaderProps {
  basePath: string
  isSupervisor: boolean
  onNavigate: (path: string) => void
}

export const SurveyHeader: React.FC<SurveyHeaderProps> = ({
  basePath,
  isSupervisor,
  onNavigate
}) => {
  return (
    <div className="space-y-4 max-w-full">
      {/* Top Banner / Breadcrumb */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-[#645B55] mb-1 font-medium">
            <span
              className="hover:text-[#A94109] cursor-pointer"
              onClick={() => onNavigate(`${basePath}/dashboard`)}
            >
              Dashboard
            </span>
            <Icon name="chevron_right" size={16} className="text-slate-400" />
            <span className="text-[#241D19] font-semibold truncate">
              {isSupervisor ? 'Giám Sát Drone & Thẩm Định AI' : 'Khảo Sát Drone & Thẩm Định AI'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#241D19] font-headline tracking-tight truncate">
            {isSupervisor ? 'Giám Sát Các Đợt Bay Khảo Sát Drone' : 'Kế Hoạch & Yêu Cầu Bay Khảo Sát Drone'}
          </h1>
          <p className="text-xs text-slate-500 mt-1 line-clamp-1">
            {isSupervisor ? 'Theo dõi hồ sơ bay và kết quả AI theo phạm vi được phép.' : 'Quản lý hồ sơ bay và thẩm định AI theo phạm vi dự án.'}
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
          {!isSupervisor && (
            <button
              onClick={() => onNavigate('/pm/surveys/create')}
              type="button"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C44D0A] hover:bg-[#A83E08] text-white text-xs font-bold transition-colors shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Icon name="add_circle" size={16} className="text-white" />
              <span>Tạo Yêu Cầu Bay</span>
            </button>
          )}
        </div>
      </div>

    </div>
  )
}
