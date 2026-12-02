import React from 'react'
import { Icon } from '../../../components/ui/Icon'

interface CreateSurveyHeaderProps {
  onBack: () => void
}

export const CreateSurveyHeader: React.FC<CreateSurveyHeaderProps> = ({ onBack }) => {
  return (
    <div className="flex items-center gap-3">
      <button
        onClick={onBack}
        type="button"
        className="p-2 hover:bg-[#FFF3E9] rounded-lg text-slate-500 hover:text-[#241D19] cursor-pointer transition-colors border border-transparent hover:border-[#EADFD7]"
        title="Quay lại danh sách đợt bay"
      >
        <Icon name="arrow_back" size={20} />
      </button>
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#241D19] font-headline tracking-tight">
          Tạo Yêu Cầu Bay Khảo Sát Trên Không
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Lập kế hoạch khảo sát theo phạm vi và điều kiện hiện có.
        </p>
      </div>
    </div>
  )
}
