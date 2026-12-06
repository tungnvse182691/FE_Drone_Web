import React, { useRef, useEffect } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { getMapLibreStyle } from '../../../utils/maplibre'
import { Icon } from '../../../components/ui/Icon'
import { HubProject } from '../projects/types'



interface ProjectMapPreviewCardProps {
  project: HubProject
  basePath: string
  isSupervisor?: boolean
  onNavigate: (path: string) => void
  activeTab?: 'MAINLINE' | 'BRANCHES'
}

export const ProjectMapPreviewCard: React.FC<ProjectMapPreviewCardProps> = ({
  project,
  basePath,
  isSupervisor = false,
  onNavigate,
  activeTab = 'MAINLINE'
}) => {
  const previewMapContainerRef = useRef<HTMLDivElement>(null)
  const previewMapInstanceRef = useRef<maplibregl.Map | null>(null)
  const routes = project.server_facts?.routes || []
  const mapRoutes = routes.filter(route => route.wgs84.length >= 2)
  const hasAlignment = mapRoutes.length > 0

  useEffect(() => {
    if (!previewMapContainerRef.current || !hasAlignment) return

    if (previewMapInstanceRef.current) {
      previewMapInstanceRef.current.remove()
      previewMapInstanceRef.current = null
    }

    const corridorCoords: [number, number][] = mapRoutes[0]?.wgs84 || []
    if (corridorCoords.length < 2) return
    const branchesList = mapRoutes.slice(1).map(route => ({id: route.routeVersionId, code: route.code, name: route.name, coords: route.wgs84}))

    const centerPoint = corridorCoords[Math.floor(corridorCoords.length / 2)]

    const map = new maplibregl.Map({
      container: previewMapContainerRef.current,
      style: getMapLibreStyle('SATELLITE'),
      center: centerPoint,
      zoom: 11,
      minZoom: 6,
      maxZoom: 18,
      pitch: 28
    })

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')

    map.on('load', () => {
      // 1. Tuyến chính (Mainline)
      map.addSource('corridor-line', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: { type: 'LineString', coordinates: corridorCoords },
          properties: {}
        }
      })

      map.addLayer({
        id: 'corridor-glow',
        type: 'line',
        source: 'corridor-line',
        paint: {
          'line-color': '#f97316',
          'line-width': 8,
          'line-opacity': activeTab === 'MAINLINE' ? 0.6 : 0.25,
          'line-blur': 3
        }
      })

      map.addLayer({
        id: 'corridor-core',
        type: 'line',
        source: 'corridor-line',
        paint: {
          'line-color': '#FFFFFF',
          'line-width': activeTab === 'MAINLINE' ? 3.5 : 2,
          'line-opacity': activeTab === 'MAINLINE' ? 1.0 : 0.45
        }
      })

      // 2. Tuyến phụ (Branches)
      if (branchesList.length > 0) {
        const branchFeatures = branchesList.map((b: any) => ({
          type: 'Feature' as const,
          geometry: {
            type: 'LineString' as const,
            coordinates: b.coords
          },
          properties: {
            id: b.id,
            code: b.code,
            name: b.name
          }
        }))

        map.addSource('branches-line', {
          type: 'geojson',
          data: {
            type: 'FeatureCollection',
            features: branchFeatures
          }
        })

        map.addLayer({
          id: 'branches-glow',
          type: 'line',
          source: 'branches-line',
          paint: {
            'line-color': '#D97706',
            'line-width': 8,
            'line-opacity': activeTab === 'BRANCHES' ? 0.65 : 0.25,
            'line-blur': 3
          }
        })

        map.addLayer({
          id: 'branches-core',
          type: 'line',
          source: 'branches-line',
          paint: {
            'line-color': '#F59E0B',
            'line-width': activeTab === 'BRANCHES' ? 4.0 : 2.5,
            'line-opacity': activeTab === 'BRANCHES' ? 1.0 : 0.45
          }
        })
      }

      // 3. Fit bounds theo activeTab
      const bounds = new maplibregl.LngLatBounds()
      if (activeTab === 'BRANCHES' && branchesList.length > 0) {
        branchesList.forEach((b: any) => {
          b.coords.forEach((c: [number, number]) => bounds.extend(c))
        })
        map.fitBounds(bounds, { padding: 35, duration: 800 })
      } else if (corridorCoords.length >= 2) {
        corridorCoords.forEach((c) => bounds.extend(c))
        map.fitBounds(bounds, { padding: 30, duration: 800 })
      }
    })

    previewMapInstanceRef.current = map

    return () => {
      map.remove()
      previewMapInstanceRef.current = null
    }
  }, [hasAlignment, project.id, project.server_facts, activeTab])

  // Lấy số lượng nhánh thực tế để hiển thị Legend
  const branchesCount = project.server_facts?.branchesCount

  return (
    <div className="rg-holo-card rounded-xl p-5 flex flex-col gap-3 font-body">
      <div className="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
        <div>
          <h2 className="text-base font-bold text-[var(--foreground)] flex items-center gap-2 font-headline">
            <Icon name="map" size={20} className="text-[var(--accent-ink)]" />
            <span>Không gian địa lý &amp; Bản đồ</span>
          </h2>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Hành lang tim tuyến WGS84 EPSG:4326
          </p>
        </div>
      </div>

      {hasAlignment ? (
        <>
          <div className="relative w-full h-44 rounded-xl overflow-hidden border border-[var(--border)]">
            <div ref={previewMapContainerRef} className="w-full h-full" />

            {/* Map Legend: Phân biệt Tuyến chính vs Tuyến phụ */}
            <div className="absolute top-2 left-2 flex items-center gap-2 bg-[var(--surface)]/92 backdrop-blur-xs px-2.5 py-1 rounded-lg text-[var(--foreground)] text-[10px] font-mono border border-[var(--border)] shadow-xs">
              <span className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${activeTab === 'MAINLINE' ? 'bg-[var(--accent)] ring-1 ring-[var(--accent-border)]' : 'bg-[var(--accent)]/60'}`} />
                <span className={activeTab === 'MAINLINE' ? 'font-bold text-[var(--foreground)]' : 'text-[var(--text-secondary)]'}>Trục chính</span>
              </span>
              {branchesCount != null && branchesCount > 0 && (
                <>
                  <span className="text-[var(--text-muted)]">•</span>
                  <span className="flex items-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${activeTab === 'BRANCHES' ? 'bg-amber-500 ring-1 ring-amber-400/50' : 'bg-amber-500/60'}`} />
                    <span className={activeTab === 'BRANCHES' ? 'font-bold text-[var(--accent-ink)]' : 'text-[var(--text-secondary)]'}>Tuyến phụ ({branchesCount})</span>
                  </span>
                </>
              )}
            </div>

            <div className="absolute bottom-2 left-2 px-2 py-1 bg-[var(--surface)]/92 backdrop-blur-xs text-[var(--foreground)] border border-[var(--border)] rounded text-[10px] font-mono">
              Tọa độ WGS84 từ server
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate(`${basePath}/projects/${project.id}/alignment`)}
            className="w-full py-2 px-3 bg-[var(--surface-subtle)] border border-[var(--border)] hover:[background:var(--cta-bg)] hover:text-[var(--cta-fg)] hover:border-transparent text-[var(--foreground)] rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer mt-1"
          >
            <span>Mở bản đồ GIS chi tiết</span>
            <Icon name="arrow_forward" size={14} />
          </button>
        </>
      ) : (
        <div className="p-6 rounded-xl bg-[var(--surface-subtle)] border border-dashed border-[var(--border)] text-center flex flex-col items-center justify-center gap-2">
          <div className="w-10 h-10 rounded-full bg-[var(--surface-muted)] text-[var(--text-muted)] flex items-center justify-center">
            <Icon name="alt_route" size={20} />
          </div>
          <span className="text-xs font-bold text-[var(--foreground)]">{project.geometry_read_error ? 'Không tải được dữ liệu tim tuyến' : routes.length ? 'Chưa có tọa độ WGS84 server để hiển thị bản đồ' : 'Chưa có tim tuyến hiện hành'}</span>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            {project.geometry_read_error ? 'Đọc dữ liệu tuyến thất bại; không coi là chưa thiết lập.' : routes.length ? 'Đã có geometry server; bản đồ này chỉ hiển thị khi server cung cấp tọa độ WGS84 hợp lệ.' : 'Chưa có tuyến hiện hành trong hồ sơ server.'}
          </p>
          {project.status === 'CLOSED' ? (
            <span className="text-[11px] font-medium text-[var(--text-secondary)] bg-[var(--surface-muted)] px-2.5 py-1 rounded border border-[var(--border)] flex items-center gap-1">
              <Icon name="lock" size={13} />
              <span>Hồ sơ đã khóa chỉ đọc</span>
            </span>
          ) : !isSupervisor ? (
            <button
              type="button"
              onClick={() => onNavigate(`${basePath}/projects/${project.id}/alignment`)}
              className="mt-1 px-3 py-1.5 rounded-lg [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
            >
              <Icon name="alt_route" size={14} />
              <span>Thiết lập tim tuyến</span>
            </button>
          ) : (
            <span className="text-[11px] font-medium rg-badge-warning px-2.5 py-1 rounded border">
              {routes.length ? project.kml_status : 'Chưa có dữ liệu tuyến hiện hành'}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
