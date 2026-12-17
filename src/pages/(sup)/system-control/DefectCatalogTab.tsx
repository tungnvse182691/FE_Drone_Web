import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { apiClient } from '../../../api/client'
import type { DefectTypeOption } from '../../../api/services/defectTypeCatalog'
import { RgSearchField } from '../../../components/ui/FormControls'
import { Empty, KV, Loading } from '../../../components/ui/PanelKit'
import { PageSubView } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'

export function DefectCatalogTab() {
  const user = useAuthStore(state => state.user)
  const authEpoch = useAuthStore(state => state.authEpoch)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const code = params.get('code')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('source')
  const rowLinks = useRef(new Map<string, HTMLAnchorElement>())
  const returnCode = useRef<string | null>(null)
  const listScroll = useRef(0)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const detailRef = useRef<HTMLElement>(null)

  const catalog = useQuery({
    queryKey: ['office-system-defect-catalog', authEpoch, user?.id, user?.role],
    enabled: !!user?.id,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<DefectTypeOption[]>('/catalog/defect-types', { signal })
      if (!Array.isArray(data) || data.some(row => typeof row?.code !== 'string' || !row.code ||
        typeof row.name !== 'string' || !row.name) || new Set(data.map(row => row.code)).size !== data.length) {
        throw new Error('Máy chủ trả danh mục lỗi sai cấu trúc.')
      }
      return data
    },
  })
  const query = search.trim().toLocaleLowerCase('vi')
  const rows = (catalog.data ?? []).filter(row => [row.name, row.code].some(value => value.toLocaleLowerCase('vi').includes(query)))
  if (sort !== 'source') rows.sort((a, b) => sort === 'name'
    ? a.name.localeCompare(b.name, 'vi') : a.code.localeCompare(b.code, 'vi'))
  const selected = catalog.data?.find(row => row.code === code)

  useEffect(() => {
    if (code) {
      returnCode.current = code
      detailRef.current?.focus({ preventScroll: true })
    } else if (returnCode.current) {
      const target = rowLinks.current.get(returnCode.current) ?? titleRef.current
      target?.focus({ preventScroll: true })
      window.scrollTo(0, listScroll.current)
      returnCode.current = null
    }
  }, [code])

  const back = useCallback(() => {
    if (location.state?.catalogList) {
      navigate(-1)
    } else {
      const next = new URLSearchParams(params)
      next.delete('code')
      setParams(next, { replace: true })
    }
  }, [location.state, navigate, params, setParams])
  const state = catalog.isPending ? <Loading>Đang tải danh mục…</Loading> : catalog.isError ? (
    <ErrorState title="Không tải được danh mục lỗi"
      message={catalog.error instanceof Error ? catalog.error.message : 'Máy chủ không trả được danh mục lỗi.'}
      onRetry={() => { void catalog.refetch() }} />
  ) : null

  if (code) return (
    <PageSubView breadcrumbs={[{ label: 'Danh mục lỗi', onClick: back }, { label: selected?.name ?? code }]}
      title={selected?.name ?? 'Thông tin loại lỗi'} onBack={back}>
      <section ref={detailRef} tabIndex={-1} className="office-support-panel">
        <header className="office-support-head"><h2>Thông tin loại lỗi</h2></header>
        {state ?? (selected ? (
          <div className="office-support-tools">
            <KV items={[{ k: 'Mã', v: selected.code, mono: true }]} />
          </div>
        ) : <Empty>Không tìm thấy loại lỗi này trong danh mục.</Empty>)}
      </section>
    </PageSubView>
  )

  return (
    <section className="office-support-panel" aria-labelledby="defect-catalog-title">
      <header className="office-support-head">
        <h2 id="defect-catalog-title" ref={titleRef} tabIndex={-1}>Loại lỗi</h2>
      </header>
      <div className="office-support-tools">
        <RgSearchField label="Tìm loại lỗi" placeholder="Tên hoặc mã loại lỗi"
          value={search} onValueChange={setSearch} />
        <select className="rg-input max-w-full sm:!w-auto" value={sort} aria-label="Sắp xếp danh mục lỗi"
          onChange={event => setSort(event.target.value)}>
          <option value="source">Thứ tự danh mục</option>
          <option value="name">Tên loại lỗi</option>
          <option value="code">Mã loại lỗi</option>
        </select>
      </div>
      {state ?? (rows.length ? (
        <ul>
          {rows.map((row, index) => {
            const next = new URLSearchParams(params)
            next.set('code', row.code)
            return <li className="office-support-row" key={row.code}>
              <span className="office-support-number">{index + 1}</span>
              <div>
                <strong className="office-support-title">{row.name}</strong>
                <span className="office-support-meta office-support-code">{row.code}</span>
              </div>
              <Link className="office-support-link office-support-actions" state={{ catalogList: true }}
                to={{ search: next.toString() }} aria-label={'Xem loại lỗi ' + row.name}
                onClick={() => { listScroll.current = window.scrollY }}
                ref={node => { if (node) rowLinks.current.set(row.code, node); else rowLinks.current.delete(row.code) }}>
                Xem loại lỗi
              </Link>
            </li>
          })}
        </ul>
      ) : <Empty>{query ? 'Không có loại lỗi phù hợp.' : 'Chưa có loại lỗi trong danh mục.'}</Empty>)}
    </section>
  )
}
