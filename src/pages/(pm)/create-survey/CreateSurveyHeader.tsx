import React from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'

interface CreateSurveyHeaderProps {
  onBack: () => void
}

export const CreateSurveyHeader: React.FC<CreateSurveyHeaderProps> = ({ onBack }) => {
  return (
    <PageHeader
      breadcrumbs={[
        { label: 'Khảo sát Drone', onClick: onBack },
        { label: 'Tạo yêu cầu bay' },
      ]}
      onBack={onBack}
      backLabel="Quay lại"
      title="Tạo yêu cầu bay khảo sát trên không"
      subtitle="Lập kế hoạch khảo sát theo phạm vi và điều kiện hiện có."
    />
  )
}
