import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { apiClient } from '../../api/client'
import { defectTypeAdminService } from '../../api/services/defectTypeAdminService'
import type { DefectTypeOption } from '../../api/services/defectTypeCatalog'
import { RgSearchField } from '../../components/ui/FormControls'
import { AppDialog } from '../../components/ui/OverlayKit'
import { Empty, Feedback, Loading, PanelButton, Pill } from '../../components/ui/PanelKit'
import { useAuthStore } from '../../store/authStore'
import { adminError, adminSearch } from './adminPresentation'

type CatalogItem = DefectTypeOption & { description?: string | null; isActive?: boolean }

export function DefectCatalog({ isSupervisor }: { isSupervisor: boolean }) {
  const epoch = useAuthStore(state => state.authEpoch)
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const code = params.get('code')
  const catalog = useQuery({
    queryKey: ['office-system-defect-catalog', epoch, isSupervisor],
    queryFn: async ({ signal }): Promise<CatalogItem[]> => {
      if (isSupervisor) return defectTypeAdminService.list()
      const { data } = await apiClient.get<DefectTypeOption[]>('/catalog/defect-types', { signal })
      if (!Array.isArray(data)) throw new Error('Danh mục lỗi sai cấu trúc.')
      return data
    },
  })
  const query = adminSearch(search)
  const rows = (catalog.data ?? []).filter(row => adminSearch(row.code + ' ' + row.name).includes(query))
  const selected = catalog.data?.find(row => row.code === code)

  function setParam(key: string, value: string, replace = false) {
    setParams(current => {
      const next = new URLSearchParams(current)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    }, { replace })
  }

  return <section className="lane-panel" aria-labelledby="lane-defect-title">
    <header className="lane-section-head"><h2 id="lane-defect-title">Loại lỗi</h2></header>
    <div className="sup-admin-filter">
      <RgSearchField label="Tìm loại lỗi" placeholder="Tên hoặc mã loại lỗi" maxLength={255}
        value={search} onValueChange={value => setParam('q', value, true)} />
      <PanelButton disabled={!search} onClick={() => setParam('q', '', true)}>Xóa lọc</PanelButton>
    </div>
    {catalog.isPending && <Loading>Đang tải danh mục lỗi…</Loading>}
    {catalog.isError && <div className="lane-pad">
      <Feedback error={adminError(catalog.error, 'Không tải được danh mục lỗi.')} />
      <PanelButton onClick={() => void catalog.refetch()}>Tải lại</PanelButton>
    </div>}
    {catalog.isSuccess && (rows.length ? <div className="lane-table-wrap">
      <table className="lane-table">
        <thead><tr><th scope="col">STT</th><th scope="col">Loại lỗi</th><th scope="col">Mã</th>
          {isSupervisor && <th scope="col">Trạng thái</th>}<th scope="col">Thao tác</th></tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.code}>
          <td className="pm-stt">{index + 1}</td><th scope="row">{row.name}</th><td className="lane-code">{row.code}</td>
          {isSupervisor && <td><Pill tone={row.isActive ? 'ok' : 'neutral'}>{row.isActive ? 'Đang áp dụng' : 'Ngừng áp dụng'}</Pill></td>}
          <td><PanelButton aria-haspopup="dialog" onClick={() => setParam('code', row.code)}>Xem loại lỗi</PanelButton></td>
        </tr>)}</tbody>
      </table>
    </div> : <Empty>{query ? 'Không có loại lỗi phù hợp.' : 'Chưa có loại lỗi trong danh mục.'}</Empty>)}
    <AppDialog open={!!code} title={selected?.name ?? 'Thông tin loại lỗi'} onOpenChange={open => {
      if (!open) setParam('code', '', true)
    }}>
      {selected ? <dl className="sup-admin-facts">
        <div><dt>Mã</dt><dd>{selected.code}</dd></div>
        {isSupervisor && <div><dt>Trạng thái</dt><dd>{selected.isActive ? 'Đang áp dụng' : 'Ngừng áp dụng'}</dd></div>}
        {selected.description && <div className="lane-wide"><dt>Mô tả</dt><dd>{selected.description}</dd></div>}
      </dl> : catalog.isPending ? <Loading /> : <Empty>Không đọc được thông tin loại lỗi đã chọn.</Empty>}
    </AppDialog>
  </section>
}
