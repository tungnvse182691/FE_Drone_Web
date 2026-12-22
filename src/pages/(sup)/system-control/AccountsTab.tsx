import React from 'react'
import * as Popover from '@radix-ui/react-popover'
import { Ban, Eye, KeyRound, Mail, Pencil, Phone, RotateCcw, Users } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { EmptyState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { TruncatedText } from '../../../components/ui/TruncatedText'
import { RgSearchField, RgSelect } from '../../../components/ui/FormControls'
import { RoleCode } from '../../../types/enums'
import { SystemUserAccount } from '../../../types/domain'
import { mapBackendRoleToRoleCode } from '../../../api/services/personnelService'

const SCOPE_STATUS_PATTERN = /^(chưa |toàn |tất cả|đang tải|không tải|chưa có|—|-)/i

function parseProjectScope(scope?: string | null): { kind: 'label'; text: string } | { kind: 'list'; items: string[] } {
  const raw = (scope || '').trim()
  if (!raw || SCOPE_STATUS_PATTERN.test(raw)) {
    return { kind: 'label', text: raw || 'Chưa phân công' }
  }
  const items = raw
    .split(/[,;•]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (items.length === 0) return { kind: 'label', text: 'Chưa phân công' }
  return { kind: 'list', items }
}

const ROLE_META: Record<string, { label: string; badgeClass: string }> = {
  [RoleCode.SUPERVISOR]: { label: 'Giám sát', badgeClass: 'rg-badge-accent' },
  [RoleCode.PROJECT_MANAGER]: { label: 'Chỉ huy trưởng', badgeClass: 'rg-badge-info' },
  [RoleCode.DRONE_OPERATOR]: { label: 'Phi công UAV', badgeClass: 'rg-badge-warn' },
  [RoleCode.REPAIR_CREW]: { label: 'Tổ thi công', badgeClass: 'rg-badge-success' },
  [RoleCode.REPORTER]: { label: 'Người phản ánh', badgeClass: 'rg-badge-neutral' },
}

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
  setAddPersonnelTab: (tab: 'NEW' | 'ASSIGN') => void
  setShowAddPersonnelModal: (show: boolean) => void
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
  setSelectedUserDetail,
  handleOpenEdit,
  handleRestoreUser,
  setUserToSuspend,
  setShowSuspendModal,
  setUserToResetPassword,
  setShowResetPasswordModal
}) => {
  return (
    <div className="rg-holo-card rounded-xl p-3 sm:p-4 flex flex-col gap-3 w-full relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#ea580c]" />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-[10px] bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-ink)] shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              Danh sách nhân sự hệ thống
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-full sm:w-56">
            <RgSearchField
              label="Tìm kiếm nhân sự"
              value={userSearchTerm}
              onValueChange={setUserSearchTerm}
              placeholder="Tìm tên, email, dự án..."
            />
          </div>

          <div className="w-52">
            <RgSelect
              label="Lọc theo vai trò"
              hideLabel
              value={userRoleFilter}
              onValueChange={setUserRoleFilter}
              options={[
                { value: 'all', label: 'Tất cả vai trò' },
                { value: RoleCode.SUPERVISOR, label: 'Giám sát' },
                { value: RoleCode.PROJECT_MANAGER, label: 'Chỉ huy trưởng' },
                { value: RoleCode.DRONE_OPERATOR, label: 'Phi công UAV' },
                { value: RoleCode.REPAIR_CREW, label: 'Tổ thi công' },
                { value: RoleCode.REPORTER, label: 'Người phản ánh' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Thông báo lỗi */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-[var(--danger)] flex items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold">Danh sách nhân sự chưa tải đầy đủ:</p>
            <p className="font-mono text-[11px] mt-0.5 text-[var(--text-secondary)]">{error}</p>
          </div>
          {onRetry && (
            <ArcButton onClick={onRetry} type="button" variant="danger" size="sm">
              Thử lại
            </ArcButton>
          )}
        </div>
      )}

      {isLoading && filteredUsers.length > 0 && <p role="status" className="text-xs text-[var(--text-muted)]">Đang tải thêm dữ liệu; danh sách có thể chưa đầy đủ.</p>}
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
        <div className="rg-table-wrap min-w-0 max-w-full overflow-x-auto rounded-[14px]">
          <table className="rg-table w-full text-left border-collapse text-xs">
            <thead>
              <tr>
                <th className="w-12 text-center whitespace-nowrap">STT</th>
                <th className="whitespace-nowrap">Thành viên</th>
                <th className="whitespace-nowrap">Liên hệ</th>
                <th className="whitespace-nowrap">Vai trò</th>
                <th className="whitespace-nowrap">Dự án phụ trách</th>
                <th className="whitespace-nowrap">Trạng thái</th>
                <th className="text-right whitespace-nowrap">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u, idx) => {
                const isCurrent = Boolean(currentUser?.id && u.id === currentUser.id)
                const isSuspended = u.status === 'SUSPENDED'
                const isInvited = u.status === 'INVITED'
                const normalizedRole = mapBackendRoleToRoleCode(u.role)
                const roleMeta = ROLE_META[normalizedRole] ?? ROLE_META[RoleCode.REPORTER]
                const scopeInfo = parseProjectScope(u.project_scope)

                return (
                  <tr
                    key={u.id ? `${u.id}-${idx}` : `user-${idx}`}
                    className={`transition-colors ${isSuspended ? 'opacity-65' : ''}`}
                  >
                    <td className="text-center font-mono text-xs text-[var(--text-muted)]">{idx + 1}</td>

                    {/* Thành viên */}
                    <td className="min-w-0 max-w-[200px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-full font-semibold flex items-center justify-center text-[11px] shrink-0 border ${
                            isCurrent
                              ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-ink)]'
                              : 'bg-[var(--surface-subtle)] border-[var(--border)] text-[var(--foreground)]'
                          }`}
                        >
                          {(u.full_name || 'U').substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <div className="min-w-0 flex-1">
                              <TruncatedText
                                text={u.full_name}
                                compactName
                                className={`font-semibold text-[13px] text-[var(--foreground)] ${isSuspended ? 'line-through opacity-55' : ''}`}
                              />
                            </div>
                            {isCurrent && (
                              <span className="shrink-0 rounded-full bg-[var(--accent-subtle)] border border-[var(--accent-border)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-ink)]">
                                Chính bạn
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Liên hệ */}
                    <td className="min-w-0 max-w-[220px]">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--foreground)] min-w-0">
                        <Mail aria-hidden="true" className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                        <span className="truncate select-all" title={u.email || undefined}>
                          <span className="sr-only">Email: </span>{u.email || '—'}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
                        <Phone aria-hidden="true" className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          <span className="sr-only">Số điện thoại: </span>{u.phone || 'Chưa có thông tin'}
                        </span>
                      </div>
                    </td>

                    {/* Vai trò (cột độc lập) */}
                    <td className="whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${roleMeta.badgeClass}`}>
                        {roleMeta.label}
                      </span>
                    </td>

                    {/* Dự án phụ trách (gọn 1 dòng 75% + Popover xem toàn bộ) */}
                    <td className="min-w-0 max-w-[220px]">
                      {scopeInfo.kind === 'label' ? (
                        <TruncatedText
                          text={scopeInfo.text}
                          compactName
                          className="text-xs text-[var(--text-muted)]"
                        />
                      ) : scopeInfo.items.length === 1 ? (
                        <TruncatedText
                          text={scopeInfo.items[0]}
                          compactName
                          className="text-xs font-medium text-[var(--foreground)]"
                        />
                      ) : (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="min-w-0 flex-1">
                            <TruncatedText
                              text={scopeInfo.items[0]}
                              compactName
                              className="text-xs font-medium text-[var(--foreground)]"
                            />
                          </div>
                          <Popover.Root>
                            <Popover.Trigger asChild>
                              <button
                                type="button"
                                className="shrink-0 inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)] cursor-pointer transition-colors"
                                title={`Xem toàn bộ ${scopeInfo.items.length} dự án phụ trách`}
                              >
                                +{scopeInfo.items.length - 1} ({scopeInfo.items.length} dự án)
                              </button>
                            </Popover.Trigger>
                            <Popover.Portal>
                              <Popover.Content
                                sideOffset={6}
                                align="start"
                                className="z-50 w-72 max-w-[85vw] rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 shadow-lg text-xs"
                              >
                                <p className="font-semibold text-[var(--foreground)] pb-2 mb-2 border-b border-[var(--border-subtle)]">
                                  Dự án phụ trách ({scopeInfo.items.length})
                                </p>
                                <ul className="space-y-1.5">
                                  {scopeInfo.items.map((projName, i) => (
                                    <li key={`${projName}-${i}`} className="text-[var(--text-secondary)] leading-snug">
                                      • {projName}
                                    </li>
                                  ))}
                                </ul>
                              </Popover.Content>
                            </Popover.Portal>
                          </Popover.Root>
                        </div>
                      )}
                    </td>

                    {/* Trạng thái */}
                    <td className="whitespace-nowrap">
                      {isSuspended ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border rg-badge-danger">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                          Đã đình chỉ
                        </span>
                      ) : isInvited ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border rg-badge-warn">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Chờ kích hoạt
                        </span>
                      ) : u.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border rg-badge-success">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Đang hoạt động
                        </span>
                      ) : <span className="text-[var(--text-muted)]">Chưa có thông tin</span>}
                    </td>

                    {/* Thao tác */}
                    <td className="text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <ArcButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedUserDetail(u)}
                          className="h-8 w-8 p-0"
                          title="Xem hồ sơ nhân sự"
                          aria-label="Xem hồ sơ nhân sự"
                        >
                          <Eye className="w-4 h-4" />
                        </ArcButton>

                        {isSupervisor && (
                          <>
                            <ArcButton
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleOpenEdit(u)}
                              className="h-8 w-8 p-0"
                              title="Chỉnh sửa phân quyền và tuyến phụ trách"
                              aria-label="Chỉnh sửa phân quyền và tuyến phụ trách"
                            >
                              <Pencil className="w-4 h-4" />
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
                                className="h-8 w-8 p-0 text-emerald-400"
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
    </div>
  )
}
