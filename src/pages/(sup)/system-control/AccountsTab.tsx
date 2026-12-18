import React from 'react'
import { ControlFilterDialog } from './ControlFilterDialog'
import { Ban, Eye, KeyRound, Mail, Pencil, Phone, RotateCcw } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { EmptyState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { RgSearchField, RgSelect } from '../../../components/ui/FormControls'
import { RoleCode } from '../../../types/enums'
import { SystemUserAccount } from '../../../types/domain'
import { mapBackendRoleToRoleCode } from '../../../api/services/personnelService'

interface AccountsTabProps {
  isSupervisor: boolean
  currentUser: { email?: string; [key: string]: any } | null
  filteredUsers: SystemUserAccount[]
  isLoading?: boolean
  error?: string | null
  onRetry?: () => void
  userSearchTerm: string
  setUserSearchTerm: (term: string) => void
  userRoleFilter: string
  setUserRoleFilter: (role: string) => void
  accountStatus: string
  setAccountStatus: (status: string) => void
  onResetFilters: () => void
  setSelectedUserDetail: (u: SystemUserAccount | null) => void
  handleOpenEdit: (u: SystemUserAccount) => void
  handleRestoreUser: (id: string) => void
  setUserToSuspend: (u: SystemUserAccount | null) => void
  setShowSuspendModal: (show: boolean) => void
  setUserToResetPassword: (u: SystemUserAccount | null) => void
  setShowResetPasswordModal: (show: boolean) => void
}

export const AccountsTab: React.FC<AccountsTabProps> = ({
  isSupervisor,
  currentUser,
  filteredUsers,
  isLoading,
  error,
  onRetry,
  userSearchTerm,
  setUserSearchTerm,
  userRoleFilter,
  setUserRoleFilter,
  accountStatus,
  setAccountStatus,
  onResetFilters,
  setSelectedUserDetail,
  handleOpenEdit,
  handleRestoreUser,
  setUserToSuspend,
  setShowSuspendModal,
  setUserToResetPassword,
  setShowResetPasswordModal
}) => {
  return (
    <section className="panel overflow-hidden" aria-labelledby="account-directory-heading">
      <div className="section-head">
        <h2 id="account-directory-heading">Danh sách tài khoản</h2>
      </div>
      <div className="ux-toolbar office-filter grid gap-2">
        <div className="office-line">
          <ControlFilterDialog id="accounts" title="Bộ lọc tài khoản"
            value={{ search: userSearchTerm, role: userRoleFilter, status: accountStatus }}
            defaults={{ search: '', role: 'all', status: '' }}
            onApply={({ search, role, status }) => {
              setUserSearchTerm(search)
              setUserRoleFilter(role)
              setAccountStatus(status)
            }}>
            {(draft, setDraft) => <>
              <RgSearchField
                label="Tìm kiếm nhân sự"
                value={draft.search}
                onValueChange={search => setDraft({ ...draft, search })}
                placeholder="Tìm theo tên"
                maxLength={255}
              />

              <RgSelect
                label="Lọc theo vai trò"
                value={draft.role}
                onValueChange={role => setDraft({ ...draft, role })}
                options={[
                  { value: 'all', label: 'Tất cả vai trò' },
                  { value: RoleCode.SUPERVISOR, label: 'Giám sát (Supervisor)' },
                  { value: RoleCode.PROJECT_MANAGER, label: 'Chỉ huy trưởng' },
                  { value: RoleCode.DRONE_OPERATOR, label: 'Kỹ sư Drone' },
                  { value: RoleCode.REPAIR_CREW, label: 'Đội trưởng thi công' },
                  { value: RoleCode.REPORTER, label: 'Người phản ánh' },
                ]}
              />
              <RgSelect label="Trạng thái tài khoản" value={draft.status}
                onValueChange={status => setDraft({ ...draft, status })} options={[
                  { value: '', label: 'Mọi trạng thái tài khoản' },
                  { value: 'ACTIVE', label: 'Đang hoạt động' },
                  { value: 'PENDING', label: 'Chờ kích hoạt' },
                  { value: 'SUSPENDED', label: 'Đã đình chỉ' },
                ]} />
            </>}
          </ControlFilterDialog>
          <ArcButton type="button" size="sm" variant="secondary" onClick={onResetFilters}
            disabled={!accountStatus && !userSearchTerm && userRoleFilter === 'all'}>Đặt lại</ArcButton>
        </div>
        {userRoleFilter === 'all' && (
          <p className="text-xs text-[var(--muted)]">Chọn vai trò Người phản ánh để tra tài khoản phản ánh.</p>
        )}
      </div>

      {/* Thông báo lỗi */}
      {error && (
        <div className="p-4 rounded-xl bg-[var(--soft)] border border-[var(--line)] text-[var(--bad)] flex items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-[var(--bad)]">Danh sách nhân sự chưa tải đầy đủ:</p>
            <p className="tabular-nums text-[11px] mt-0.5">{error}</p>
          </div>
          {onRetry && (
            <ArcButton onClick={onRetry} type="button" variant="danger" size="sm">
              Thử lại
            </ArcButton>
          )}
        </div>
      )}

      {isLoading && filteredUsers.length > 0 && <p role="status" className="text-xs opacity-70">Đang tải thêm dữ liệu; danh sách có thể chưa đầy đủ.</p>}
      {isLoading && filteredUsers.length === 0 ? (
        <div role="status" aria-label="Đang tải danh sách nhân sự…">
          <SkeletonLayout variant="table" />
        </div>
      ) : filteredUsers.length === 0 ? (
        <EmptyState
          title={error ? 'Chưa tải được danh sách đầy đủ' : 'Không có nhân sự phù hợp trong phạm vi và bộ lọc hiện tại'}
          description={!error && (userSearchTerm.trim() || userRoleFilter !== 'all') ? 'Vui lòng kiểm tra bộ lọc tìm kiếm.' : undefined}
          icon="person_off"
        />
      ) : (
        <div className="office-scroll-table" role="region" aria-label="Danh sách tài khoản" tabIndex={0}>
          <table className="rg-table w-full text-left border-collapse text-sm">
            <thead className="office-column-label">
              <tr>
                <th scope="col" className="w-12 text-center">STT</th>
                <th scope="col">Thành viên</th>
                <th scope="col">Vai trò</th>
                <th scope="col">Trạng thái tài khoản</th>
                <th scope="col" className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u, idx) => {
                const isCurrent = Boolean(currentUser?.id && u.id === currentUser.id)
                const isSuspended = u.status === 'SUSPENDED'
                const isInvited = u.status === 'INVITED'
                const normalizedRole = mapBackendRoleToRoleCode(u.role)

                return (
                  <tr
                    key={u.id ? `${u.id}-${idx}` : `user-${idx}`}
                    className={`transition-colors ${isSuspended ? 'opacity-65' : ''}`}
                  >
                    <td className="pm-stt text-center text-xs text-[var(--muted)]">{idx + 1}</td>
                    {/* Thành viên */}
                    <td className="min-w-[140px] max-w-[240px]">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-full font-bold flex items-center justify-center text-[11px] text-white shrink-0 ${
                            isSuspended
                              ? 'bg-[var(--muted)]'
                              : normalizedRole === RoleCode.SUPERVISOR
                              ? 'bg-[var(--brand)]'
                              : normalizedRole === RoleCode.PROJECT_MANAGER
                              ? 'bg-[var(--info)]'
                              : normalizedRole === RoleCode.DRONE_OPERATOR
                              ? 'bg-[var(--warn)]'
                              : normalizedRole === RoleCode.REPAIR_CREW
                              ? 'bg-[var(--good)]'
                              : 'bg-[var(--info)]'
                          }`}
                        >
                          {u.full_name.substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold flex flex-wrap items-center gap-1.5 leading-tight [overflow-wrap:anywhere]">
                            <span className={isSuspended ? 'line-through opacity-55' : ''}>
                              {u.full_name}
                            </span>
                            {isCurrent && (
                              <span className="text-[10px] text-[var(--brand)] font-bold tabular-nums shrink-0">
                                (Chính bạn)
                              </span>
                            )}
                          </div>
                          <div className="flex items-start gap-1.5 tabular-nums text-xs opacity-85">
                            <Mail aria-hidden="true" className="w-3.5 h-3.5 opacity-60 shrink-0 mt-0.5" />
                            <span className="min-w-0 max-w-[260px] [overflow-wrap:anywhere] select-all">
                              <span className="sr-only">Email: </span>{u.email || 'Chưa có thông tin'}
                            </span>
                          </div>
                          <div className="mt-1 flex items-start gap-1.5 tabular-nums text-xs opacity-85">
                            <Phone aria-hidden="true" className="w-3.5 h-3.5 opacity-60 shrink-0 mt-0.5" />
                            <span className="min-w-0 [overflow-wrap:anywhere]">
                              <span className="sr-only">Số điện thoại: </span>{u.phone || 'Chưa có thông tin'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Vai trò & Dự án phụ trách */}
                    <td>
                      <div className="flex flex-col gap-1 items-start">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full tabular-nums text-[11px] font-bold border ${
                            normalizedRole === RoleCode.SUPERVISOR
                              ? 'bg-purple-500/15 text-purple-800 border-purple-500/30'
                              : normalizedRole === RoleCode.PROJECT_MANAGER
                              ? 'bg-[var(--soft)] text-[var(--info)] border-[var(--line)]'
                              : normalizedRole === RoleCode.DRONE_OPERATOR
                              ? 'bg-[var(--soft)] text-[var(--warn)] border-[var(--line)]'
                              : normalizedRole === RoleCode.REPAIR_CREW
                              ? 'bg-[var(--soft)] text-[var(--good)] border-[var(--line)]'
                              : 'bg-[var(--soft)] text-[var(--info)] border-[var(--line)]'
                          }`}
                        >
                          {normalizedRole === RoleCode.SUPERVISOR
                            ? 'Giám sát'
                            : normalizedRole === RoleCode.PROJECT_MANAGER
                            ? 'Chỉ huy trưởng'
                            : normalizedRole === RoleCode.DRONE_OPERATOR
                            ? 'Phi công UAV'
                            : normalizedRole === RoleCode.REPAIR_CREW
                            ? 'Tổ thi công'
                            : 'Người phản ánh'}
                        </span>
                        <span
                          className="text-[11px] text-[var(--brand)] font-medium min-w-0 max-w-[240px] break-words [overflow-wrap:anywhere] block"
                          title={u.project_scope}
                        >
                          {u.project_scope}
                        </span>
                      </div>
                    </td>

                    {/* Trạng thái */}
                    <td>
                      {isSuspended ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--soft)] text-[var(--bad)] border border-[var(--line)]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--bad)]" />
                          ĐÃ ĐÌNH CHỈ
                        </span>
                      ) : isInvited ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--soft)] text-[var(--warn)] border border-[var(--line)]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--warn)]" />
                          CHỜ KÍCH HOẠT
                        </span>
                      ) : u.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--soft)] text-[var(--good)] border border-[var(--line)]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--good)]" />
                          ĐANG HOẠT ĐỘNG
                        </span>
                      ) : <span className="opacity-65">Chưa có thông tin</span>}
                    </td>

                    {/* Hành động */}
                    <td className="text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <ArcButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedUserDetail(u)}
                          aria-haspopup="dialog"
                          title="Xem hồ sơ nhân sự"
                          aria-label="Xem hồ sơ nhân sự"
                        >
                          <Eye className="w-4 h-4" aria-hidden="true" /> Xem
                        </ArcButton>

                        {isSupervisor && (
                          <>
                            <ArcButton
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenEdit(u)}
                              aria-haspopup="dialog"
                              title="Chỉnh sửa phân quyền và tuyến phụ trách"
                              aria-label="Chỉnh sửa phân quyền và tuyến phụ trách"
                            >
                              <Pencil className="w-4 h-4" aria-hidden="true" /> Chỉnh sửa
                            </ArcButton>

                            <ArcButton
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setUserToResetPassword(u)
                                setShowResetPasswordModal(true)
                              }}
                              className="h-8 w-8 p-0"
                              title="Đặt lại mật khẩu tạm thời"
                              aria-label="Đặt lại mật khẩu tạm thời"
                            >
                              <KeyRound className="w-4 h-4" />
                            </ArcButton>

                            {isSuspended ? (
                              <ArcButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleRestoreUser(u.id)}
                                className="h-8 w-8 p-0 text-[var(--good)]"
                                title="Khôi phục tài khoản"
                                aria-label="Khôi phục tài khoản"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </ArcButton>
                            ) : (
                              <ArcButton
                                type="button"
                                variant="danger"
                                size="sm"
                                onClick={() => {
                                  setUserToSuspend(u)
                                  setShowSuspendModal(true)
                                }}
                                className="h-8 w-8 p-0"
                                title="Đình chỉ tài khoản"
                                aria-label="Đình chỉ tài khoản"
                              >
                                <Ban className="w-4 h-4" />
                              </ArcButton>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
