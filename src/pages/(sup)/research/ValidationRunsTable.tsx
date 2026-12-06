import React from 'react'
import { Card } from '../../../components/ui/Card'
import { MeasurementValidationRun } from '../../../types/domain'

interface ValidationRunsTableProps {
  runs: MeasurementValidationRun[]
}

export const ValidationRunsTable: React.FC<ValidationRunsTableProps> = ({ runs }) => {
  const formatMeasurementType = (type: string) => {
    switch (type) {
      case 'DEPRESSION_DEPTH':
        return 'Đo độ sâu lún võng'
      case 'SLAB_FAULTING_HEIGHT':
        return 'Đo chênh cốt mép tấm'
      case 'SHOULDER_EROSION_EXTENT':
        return 'Đo xói lở lề đường'
      default:
        return type
    }
  }

  return (
    <Card
      title="Lịch Sử Các Đợt Kiểm Định Thực Nghiệm (FR-31 / MET-12)"
      subtitle="Lưu vết đối soát số đo hình học theo từng phiên bản mô hình và đợt khảo sát hiện trường (BR-44)"
    >
      <div className="rg-table-wrap overflow-x-auto">
        <table className="rg-table w-full text-xs text-left">
          <thead>
            <tr>
              <th className="w-12 text-center">STT</th>
              <th>MÃ ĐỢT KIỂM ĐỊNH</th>
              <th>MÔ HÌNH &amp; PHƯƠNG PHÁP ĐO</th>
              <th>TẬP MẪU ĐỐI SOÁT</th>
              <th className="text-center">NGUỒN DỮ LIỆU</th>
              <th className="text-center">MẪU ĐẠT / LOẠI</th>
              <th className="text-right">BIAS (MM)</th>
              <th className="text-right">MAE (MM)</th>
              <th className="text-right">RMSE (MM)</th>
              <th>NGƯỜI KÍCH HOẠT &amp; THỜI GIAN</th>
              <th className="text-center">TRẠNG THÁI</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r, idx) => (
              <tr key={r.id} className="transition-colors">
                <td className="text-center font-mono text-xs opacity-70">{idx + 1}</td>
                <td>
                  <div className="font-mono font-bold text-orange-400 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[14px]">analytics</span>
                    <span>{r.run_code}</span>
                  </div>
                  <div className="text-[10px] opacity-70 mt-0.5">
                    {formatMeasurementType(r.measurement_type)}
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-semibold text-slate-800">{r.algorithm_version}</div>
                  <div className="text-[11px] text-slate-500 line-clamp-1" title={r.method_name}>
                    {r.method_name}
                  </div>
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-medium text-slate-700">{r.dataset_name}</div>
                  <div className="text-[10px] text-slate-400">
                    Tổng số: {r.sample_count} cặp đối soát
                  </div>
                </td>
                <td className="py-2.5 px-3 text-center">
                  {r.is_mock_data ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                      GIẢ LẬP
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      THỰC ĐỊA
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-center">
                  <span className="font-bold text-emerald-700 font-mono">{r.used_count}</span>
                  <span className="text-slate-400"> / </span>
                  <span className="font-semibold text-rose-600 font-mono">{r.excluded_count} loại</span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-700">
                  {r.bias > 0 ? `+${r.bias.toFixed(1)}` : r.bias.toFixed(1)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-purple-700">
                  {r.mae.toFixed(1)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                  {r.rmse.toFixed(1)}
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-medium text-slate-700">{r.triggered_by_name}</div>
                  <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                    <span className="material-symbols-outlined text-[12px]">schedule</span>
                    <span>{r.executed_at}</span>
                  </div>
                </td>
                <td className="py-2.5 px-3 text-center">
                  {r.status === 'COMPLETED' && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      HOÀN TẤT
                    </span>
                  )}
                  {r.status === 'RUNNING' && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      ĐANG XỬ LÝ (202)
                    </span>
                  )}
                  {r.status === 'FAILED' && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      THẤT BÀI
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
