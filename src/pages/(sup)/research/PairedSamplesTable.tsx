import React from 'react'
import { Card } from '../../../components/ui/Card'
import { MeasurementValidationSample } from '../../../types/domain'

interface PairedSamplesTableProps {
  samples: MeasurementValidationSample[]
  filteredSamples: MeasurementValidationSample[]
  sampleFilter: 'ALL' | 'INCLUDED' | 'EXCLUDED' | 'OUTLIER'
  setSampleFilter: (filter: 'ALL' | 'INCLUDED' | 'EXCLUDED' | 'OUTLIER') => void
}

export const PairedSamplesTable: React.FC<PairedSamplesTableProps> = ({
  samples,
  filteredSamples,
  sampleFilter,
  setSampleFilter
}) => {
  return (
    <Card
      title="Bảng Đối Soát Cặp Mẫu: Số Đo Thực Địa &amp; Số Đo Mô Hình AI"
      subtitle="Căn cứ quy chuẩn RS01–RS06: Mỗi mẫu có mã định danh duy nhất, ghi rõ dụng cụ đo cơ học và kỹ sư thực hiện"
    >
      {/* Bộ lọc trạng thái mẫu (Thuần Việt) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-semibold text-slate-500 mr-1">Lọc trạng thái:</span>
          {(['ALL', 'INCLUDED', 'EXCLUDED', 'OUTLIER'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setSampleFilter(st)}
              type="button"
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                sampleFilter === st
                  ? 'bg-slate-900 text-white font-semibold shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' && `Tất cả (${samples.length})`}
              {st === 'INCLUDED' && `Hợp lệ (${samples.filter((s) => s.inclusion_status === 'INCLUDED').length})`}
              {st === 'EXCLUDED' && `Bị loại (${samples.filter((s) => s.inclusion_status === 'EXCLUDED').length})`}
              {st === 'OUTLIER' && `Ngoại lai (${samples.filter((s) => s.inclusion_status === 'OUTLIER').length})`}
            </button>
          ))}
        </div>

        <div className="text-xs font-mono text-orange-400">
          {filteredSamples.length} / {samples.length} mẫu kiểm định
        </div>
      </div>

      {/* Table */}
      <div className="rg-table-wrap overflow-x-auto">
        <table className="rg-table w-full text-xs text-left">
          <thead>
            <tr>
              <th className="w-12 text-center">STT</th>
              <th>MÃ MẪU</th>
              <th>LOẠI HƯ HỎNG</th>
              <th>LÝ TRÌNH</th>
              <th className="text-right">THỰC ĐỊA (MM)</th>
              <th className="text-right">TRÍCH XUẤT AI (MM)</th>
              <th className="text-right">SAI SỐ (MM)</th>
              <th className="text-center">TRẠNG THÁI</th>
              <th>DỤNG CỤ ĐO &amp; KỸ SƯ THỰC HIỆN</th>
            </tr>
          </thead>
          <tbody>
            {filteredSamples.map((s, idx) => (
              <tr key={s.id} className="transition-colors">
                <td className="text-center font-mono text-xs opacity-70">{idx + 1}</td>
                <td className="font-mono font-bold text-orange-400">
                  {s.sample_id}
                </td>
                <td className="font-semibold">
                  {s.defect_name_vi}
                </td>
                <td className="opacity-75 font-mono">
                  Km{s.chainage_km.toFixed(3)}
                </td>
                <td className="text-right font-bold text-emerald-400 font-mono">
                  {s.ground_truth_value.toFixed(1)}
                </td>
                <td className="text-right font-bold text-sky-400 font-mono">
                  {s.derived_value.toFixed(1)}
                </td>
                <td
                  className={`text-right font-mono font-bold ${
                    Math.abs(s.signed_error) > 5 ? 'text-rose-400' : ''
                  }`}
                >
                  {s.signed_error > 0 ? `+${s.signed_error.toFixed(1)}` : s.signed_error.toFixed(1)} mm
                </td>
                <td className="text-center">
                  {s.inclusion_status === 'INCLUDED' && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      HỢP LỆ
                    </span>
                  )}
                  {s.inclusion_status === 'EXCLUDED' && (
                    <span
                      className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200"
                      title={s.exclusion_reason}
                    >
                      BỊ LOẠI
                    </span>
                  )}
                  {s.inclusion_status === 'OUTLIER' && (
                    <span
                      className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200"
                      title={s.exclusion_reason}
                    >
                      NGOẠI LAI
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-slate-600">
                  <div className="font-medium text-slate-800">{s.instrument_name}</div>
                  <div className="text-[11px] text-slate-400">{s.measured_by}</div>
                  {s.exclusion_reason && (
                    <div className="text-[11px] text-rose-600 mt-0.5">
                      Lý do: {s.exclusion_reason}
                    </div>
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
