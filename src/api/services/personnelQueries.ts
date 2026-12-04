import { queryOptions } from '@tanstack/react-query'
import { personnelService } from './personnelService'

export const staffDirectoryKey = (epoch: number, id?: string, role?: string) =>
  ['staff-directory', epoch, id, role] as const

export const staffDirectoryQuery = (
  epoch: number,
  id: string | undefined,
  role: string | undefined,
  filters: Parameters<typeof personnelService.fetchStaffDirectory>[0] = {},
) => queryOptions({
  queryKey: [...staffDirectoryKey(epoch, id, role), filters] as const,
  queryFn: ({ signal }) => personnelService.fetchStaffDirectory(filters, signal),
})
