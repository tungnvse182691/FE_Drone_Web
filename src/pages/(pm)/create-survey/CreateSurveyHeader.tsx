import React from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'

interface CreateSurveyHeaderProps {
  onBack: () => void
}

export const CreateSurveyHeader: React.FC<CreateSurveyHeaderProps> = ({ onBack }) => {
  return (
    <PageHeader
      onBack={onBack}
      backLabel="Quay lại"
      backInBreadcrumb
      title="Tạo yêu cầu bay khảo sát trên không"
      subtitle="Lập kế hoạch khảo sát theo phạm vi và điều kiện hiện có."
    />
  )
}
