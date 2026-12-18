import React from 'react'

interface SimulatorTelemetryGridProps {
  altitude: number
  speed: number
  photosCount: number
  battery: number
}

export const SimulatorTelemetryGrid: React.FC<SimulatorTelemetryGridProps> = ({
  altitude,
  speed,
  photosCount,
  battery
}) => {
  return (
    <div className="grid grid-cols-4 gap-3 bg-[var(--surface)] text-[var(--ink)] rounded-xl p-4 tabular-nums text-xs border border-[var(--line)]">
      <div>
        <div className="text-[10px] text-[var(--muted)] uppercase tracking-wider">Cao Độ (Altitude)</div>
        <div className="text-base font-bold text-[var(--warn)] mt-0.5">{altitude.toFixed(1)} m</div>
        <div className="text-[10px] text-[var(--muted)] font-sans">AGL chuẩn RTK</div>
      </div>
      <div>
        <div className="text-[10px] text-[var(--muted)] uppercase tracking-wider">Tốc Độ Bay</div>
        <div className="text-base font-bold text-[var(--good)] mt-0.5">{speed.toFixed(1)} m/s</div>
        <div className="text-[10px] text-[var(--muted)] font-sans">Cruise Speed</div>
      </div>
      <div>
        <div className="text-[10px] text-[var(--muted)] uppercase tracking-wider">Ảnh Thu Nạp</div>
        <div className="text-base font-bold text-[var(--brand)] mt-0.5">{photosCount} / 1,920</div>
        <div className="text-[10px] text-[var(--muted)] font-sans">GSD: 1.15 cm/pixel</div>
      </div>
      <div>
        <div className="text-[10px] text-[var(--muted)] uppercase tracking-wider">Pin Thiết Bị</div>
        <div className="text-base font-bold text-[var(--info)] mt-0.5">{battery}%</div>
        <div className="text-[10px] text-[var(--muted)] font-sans">TB30 Intelligent Bat</div>
      </div>
    </div>
  )
}
