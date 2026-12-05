import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Icon } from '../../../components/ui/Icon'
import { type SurveyMissionItem as SurveyMission } from '../../../api/services'
import { SimulatorTelemetryGrid } from './SimulatorTelemetryGrid'

interface DroneSimulatorModalProps {
  isOpen: boolean
  mission: SurveyMission | null
  simStep: 'IDLE' | 'FLYING' | 'INGESTING' | 'AI_SCANNING' | 'COMPLETED'
  simFlightProgress: number
  simPhotosCount: number
  simDefectCount: number
  simAltitude: number
  simSpeed: number
  simBattery: number
  basePath: string
  onClose: () => void
  onRunSimulation: () => void
  onNavigate: (path: string) => void
}

export const DroneSimulatorModal: React.FC<DroneSimulatorModalProps> = ({
  isOpen,
  mission,
  simStep,
  simFlightProgress,
  simPhotosCount,
  simDefectCount,
  simAltitude,
  simSpeed,
  simBattery,
  basePath,
  onClose,
  onRunSimulation,
  onNavigate
}) => {
  if (!isOpen || !mission) return null

  return (
    <PageModalSlot
      isOpen={isOpen && Boolean(mission)}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Khảo sát Drone', onClick: onClose },
        { label: `Mô phỏng ${mission?.code || ''}` },
      ]}
      title="Mô phỏng chuyến bay Drone"
      subtitle="Mô phỏng quá trình cất cánh, thu nạp không ảnh 4K và kích hoạt pipeline AI."
      badge={
        mission ? (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)]">
            RTK FIX · {mission.code}
          </span>
        ) : undefined
      }
      backLabel="Quay lại danh sách"
    >
      {mission && (
        <div className="max-w-3xl rg-holo-card p-6 space-y-5">
          {/* Mission Summary Banner */}
          <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-bold text-[var(--foreground)]">{mission.title}</div>
              <div className="text-[11px] text-[var(--text-muted)] font-mono mt-0.5">
                {mission.project_name} • {mission.start_km} → {mission.end_km}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-1 flex items-center gap-2 flex-wrap">
                <span>Phi công: <strong>{mission.pilot_name}</strong></span>
                <span>•</span>
                <span>Thiết bị: <strong>{mission.drone_model}</strong></span>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                mission.status === 'PENDING_AI_REVIEW'
                  ? 'bg-[var(--accent-subtle)] text-[var(--accent-ink)] border-[var(--accent-border)]'
                  : 'bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)]'
              }`}>
                {mission.status === 'PENDING_AI_REVIEW' ? 'Chờ Thẩm Định AI' : 'Đang Lên Lịch (SCHEDULED)'}
              </span>
            </div>
          </div>

          {/* Live Telemetry Display */}
          <SimulatorTelemetryGrid
            altitude={simAltitude}
            speed={simSpeed}
            photosCount={simPhotosCount}
            battery={simBattery}
          />

          {/* Progress Steps Timeline */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider flex items-center justify-between">
              <span>Tiến Trình Chuyến Bay & Pipeline AI</span>
              <span className="text-[var(--accent-ink)] font-mono font-medium">
                {simStep === 'IDLE' && 'Sẵn sàng khởi động'}
                {simStep === 'FLYING' && 'Giai đoạn 1/3: Bay quét hành lang'}
                {simStep === 'INGESTING' && 'Giai đoạn 2/3: Truyền ảnh trực giao 4K'}
                {simStep === 'AI_SCANNING' && 'Giai đoạn 3/3: Pipeline AI phát hiện lỗi'}
                {simStep === 'COMPLETED' && 'Hoàn thành 100%'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Step 1 */}
              <div className={`p-3 rounded-xl border text-xs transition-all ${
                simStep === 'FLYING'
                  ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] ring-1 ring-[var(--accent-border)] text-[var(--foreground)]'
                  : simFlightProgress === 100
                  ? 'bg-emerald-50/70 border-emerald-200 text-slate-700'
                  : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--text-muted)]'
              }`}>
                <div className="flex items-center gap-2 font-bold mb-1">
                  {simFlightProgress === 100 ? (
                    <Icon name="check_circle" size={16} className="text-[#2F9E44]" />
                  ) : simStep === 'FLYING' ? (
                    <Icon name="sync" size={16} className="text-[var(--accent-ink)] animate-spin" />
                  ) : (
                    <Icon name="flight_takeoff" size={16} className="text-[var(--text-muted)]" />
                  )}
                  <span>1. Quét Waypoints RTK</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Tự động bay theo tọa độ trắc dọc {mission.start_km} → {mission.end_km}.
                </p>
                {simStep === 'FLYING' && (
                  <div className="w-full bg-[var(--surface-muted)] h-1.5 rounded-full overflow-hidden mt-2">
                    <div
                      className="bg-[var(--accent)] h-full transition-all duration-200"
                      style={{ width: `${simFlightProgress}%` }}
                    ></div>
                  </div>
                )}
              </div>

              {/* Step 2 */}
              <div className={`p-3 rounded-xl border text-xs transition-all ${
                simStep === 'INGESTING'
                  ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] ring-1 ring-[var(--accent-border)] text-[var(--foreground)]'
                  : simPhotosCount === 100
                  ? 'bg-emerald-50/70 border-emerald-200 text-slate-700'
                  : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--text-muted)]'
              }`}>
                <div className="flex items-center gap-2 font-bold mb-1">
                  {simPhotosCount === 100 ? (
                    <Icon name="check_circle" size={16} className="text-[#2F9E44]" />
                  ) : simStep === 'INGESTING' ? (
                    <Icon name="sync" size={16} className="text-[var(--accent-ink)] animate-spin" />
                  ) : (
                    <Icon name="photo_camera" size={16} className="text-[var(--text-muted)]" />
                  )}
                  <span>2. Nạp Ảnh Trực Giao</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Nạp 1,920 ảnh 4K và trích xuất EXIF GPS, độ cao, góc chụp.
                </p>
                {simStep === 'INGESTING' && (
                  <div className="w-full bg-[var(--surface-muted)] h-1.5 rounded-full overflow-hidden mt-2">
                    <div
                      className="bg-[var(--accent)] h-full transition-all duration-150"
                      style={{ width: `${(simPhotosCount / 100) * 100}%` }}
                    ></div>
                  </div>
                )}
              </div>

              {/* Step 3 */}
              <div className={`p-3 rounded-xl border text-xs transition-all ${
                simStep === 'AI_SCANNING'
                  ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] ring-1 ring-[var(--accent-border)] text-[var(--foreground)]'
                  : simStep === 'COMPLETED'
                  ? 'bg-emerald-50/70 border-emerald-200 text-slate-700'
                  : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--text-muted)]'
              }`}>
                <div className="flex items-center gap-2 font-bold mb-1">
                  {simStep === 'COMPLETED' ? (
                    <Icon name="check_circle" size={16} className="text-[#2F9E44]" />
                  ) : simStep === 'AI_SCANNING' ? (
                    <Icon name="sync" size={16} className="text-[var(--accent-ink)] animate-spin" />
                  ) : (
                    <Icon name="memory" size={16} className="text-[var(--text-muted)]" />
                  )}
                  <span>3. Road-YOLOv9 Quét Lỗi</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Phát hiện vết nứt, ổ gà, lún vệt bánh xe ({simDefectCount} khiếm khuyết).
                </p>
                {simStep === 'AI_SCANNING' && (
                  <div className="w-full bg-[var(--surface-muted)] h-1.5 rounded-full overflow-hidden mt-2">
                    <div
                      className="bg-[var(--accent)] h-full transition-all duration-200"
                      style={{ width: `${(simDefectCount / 8) * 100}%` }}
                    ></div>
                  </div>
                )}
              </div>
            </div>
          </div>

            {/* Completion Success Callout */}
            {simStep === 'COMPLETED' && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between gap-4 animate-in fade-in duration-300">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#2F9E44] text-white flex items-center justify-center shrink-0">
                    <Icon name="verified" size={20} className="text-white" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-emerald-900">
                      Chuyến bay mô phỏng đã hoàn tất thành công!
                    </div>
                    <div className="text-xs text-emerald-700 mt-0.5">
                      Nhiệm vụ [{mission.code}] đã chuyển sang <strong>PENDING_AI_REVIEW</strong>. Đã sẵn sàng mở khung hình để Project Manager thẩm định khung nhận diện!
                    </div>
                  </div>
                </div>
              </div>
            )}

        <div className="border-t border-[var(--rg-border)] pt-4 flex items-center justify-between gap-3">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Đóng
          </ArcButton>

          <div className="flex items-center gap-2">
            {simStep === 'IDLE' && (
              <ArcButton
                type="button"
                variant="primary"
                size="sm"
                disabled
                title="Tiến độ chuyến bay phải được xác nhận bởi dữ liệu máy chủ."
                onClick={onRunSimulation}
              >
                <Icon name="play_arrow" size={16} />
                <span>Bắt đầu mô phỏng bay</span>
              </ArcButton>
            )}

            {(simStep === 'FLYING' || simStep === 'INGESTING' || simStep === 'AI_SCANNING') && (
              <ArcButton disabled loading variant="secondary" size="sm" type="button">
                <span>Đang mô phỏng &amp; xử lý Pipeline...</span>
              </ArcButton>
            )}

            {simStep === 'COMPLETED' && (
              <ArcButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  onClose()
                  onNavigate(`${basePath}/surveys/${mission.id}/review`)
                }}
              >
                <Icon name="auto_awesome" size={16} />
                <span>Mở Canvas thẩm định AI</span>
              </ArcButton>
            )}
          </div>
        </div>
      </div>
      )}
    </PageModalSlot>
  )
}
