import type { HubProject } from '../types/domain'

export function validWarrantyDates(start?: string, end?: string): boolean {
  const valid = (value?: string) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
  return valid(start) && valid(end) && end! >= start!
}

export function projectCreateDateIssue(status?: number, data?: { code?: string; field?: string; errors?: unknown }):
  { field: 'handoverDate' | 'warrantyEndDate'; message: string } | null {
  let field = typeof data?.field === 'string' ? data.field : undefined
  if (status === 400 && !field && data?.errors && typeof data.errors === 'object') {
    field = Object.keys(data.errors).find(key => ['warrantyenddate', 'enddate', 'handoverdate'].includes(key.toLowerCase()))
  }
  const name = field?.toLowerCase()
  if (status === 400) {
    if (name === 'handoverdate') return { field: 'handoverDate', message: 'Nhập ngày bàn giao.' }
    if (name === 'warrantyenddate' || name === 'enddate') return { field: 'warrantyEndDate', message: 'Nhập ngày hết hạn bảo hành.' }
  }
  if (status === 422 && data?.code === 'warranty_dates_invalid') {
    return { field: name === 'handoverdate' ? 'handoverDate' : 'warrantyEndDate', message: 'Ngày hết hạn bảo hành phải từ ngày bàn giao trở đi.' }
  }
  if (status === 422 && data?.code === 'project_dates_invalid' && name === 'enddate') {
    return { field: 'warrantyEndDate', message: 'Ngày kết thúc dự án phải từ ngày bắt đầu trở đi.' }
  }
  return null
}

export function hasWarrantyData(project: HubProject): boolean {
  return !project.warranty_data_missing && validWarrantyDates(project.warranty_start_date || project.handover_date, project.warranty_end_date) &&
    Number.isFinite(project.days_remaining) && Number.isFinite(project.warranty_passed_percent)
}
