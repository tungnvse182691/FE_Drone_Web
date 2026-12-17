import React from 'react'
import { DefectTypeOption } from '../../../api/services/defectTypeCatalog'
import { DEFECT_CATALOG_READONLY } from './useSystemControlState'
import { DefectTypeAdminPanel } from './DefectTypeAdminPanel'
import { Empty, Feedback, Loading, PanelButton } from '../../../components/ui/PanelKit'

export interface DefectCatalogTabProps {
  defectCatalog: DefectTypeOption[]
  loading: boolean
  error: string | null
  onRetry: () => void
  isPM: boolean
}

export const DefectCatalogTab: React.FC<DefectCatalogTabProps> = ({
  defectCatalog, loading, error, onRetry, isPM,
}) => (
  <section className="office-support-panel" aria-labelledby="defect-catalog-title">
    <div className="office-support-head">
      <h2 id="defect-catalog-title">Danh mục khiếm khuyết TCVN</h2>
      {isPM && <span className="text-xs text-[var(--text-secondary)]">{DEFECT_CATALOG_READONLY}</span>}
    </div>
    {!isPM ? <DefectTypeAdminPanel /> : (
      <>
        {loading && <Loading>Đang tải danh mục…</Loading>}
        {error && (
          <div className="office-support-tools">
            <Feedback error={error} />
            <PanelButton onClick={onRetry}>Tải lại</PanelButton>
          </div>
        )}
        {!loading && !error && defectCatalog.length === 0 && <Empty>Chưa có loại hư hỏng trong danh mục.</Empty>}
        {defectCatalog.length > 0 && (
          <>
            <div className="office-support-row office-support-columns" aria-hidden="true">
              <span>STT</span><span>Tên / Mã loại hư hỏng</span><span />
            </div>
            <ol>
              {defectCatalog.map((item, index) => (
                <li className="office-support-row" key={item.code}>
                  <span className="office-support-number" aria-label={`STT ${index + 1}`}>{index + 1}</span>
                  <div>
                    <strong className="office-support-title">{item.name}</strong>
                    <span className="office-support-meta office-support-code">{item.code}</span>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </>
    )}
  </section>
)
