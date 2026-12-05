import React, { useState } from 'react'
import { UserPlus, Mail, UserCheck, Send, CheckSquare, Square, FolderKanban, Lock } from 'lucide-react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RoleCode } from '../../../types/enums'
import { SystemUserAccount } from '../../../types/domain'

export interface AddPersonnelModalProps {
  assignmentBusy?: boolean
  assignmentBlockedReason?: string
  assignmentDateError?: string
  assignmentReasonError?: string
  currentPrimaryPmName?: string
  currentPrimaryPmId?: string
  assignmentMessage?: string
  assignmentLabel?: string
  assignmentPending?: boolean
  assignmentCompared?: boolean
  onCancel?: () => void
  invitationBusy?: boolean
  blockedReason?: string

  showAddPersonnelModal: boolean
  setShowAddPersonnelModal: (show: boolean) => void
  addPersonnelTab: 'NEW' | 'ASSIGN'
  setAddPersonnelTab: (tab: 'NEW' | 'ASSIGN') => void
  newPersonnelName: string
  setNewPersonnelName: (val: string) => void
  newPersonnelEmail: string
  setNewPersonnelEmail: (val: string) => void
  newPersonnelPhone: string
  setNewPersonnelPhone: (val: string) => void
  newPersonnelRole: RoleCode
  setNewPersonnelRole: (val: RoleCode) => void
  newPersonnelProjectIds: string[]
  toggleNewPersonnelProject: (id: string) => void
  selectAllNewPersonnelProjects: () => void
  clearAllNewPersonnelProjects: () => void
  assignExistingUserId: string
  setAssignExistingUserId: (val: string) => void
  assignExistingProjectIds: string[]
  toggleAssignExistingProject: (id: string) => void
  selectAllAssignExistingProjects: () => void
  clearAllAssignExistingProjects: () => void
  usersList: SystemUserAccount[]
  projectsList: Array<{ id: string; name: string; code?: string; pm_user_id?: string; pm_name?: string }>
  assignEffectiveFrom?: string
  setAssignEffectiveFrom?: (val: string) => void
  assignReason?: string
  setAssignReason?: (val: string) => void
  handleAddPersonnelSubmit: (e: React.FormEvent) => void
}

export const AddPersonnelModal: React.FC<AddPersonnelModalProps> = ({
  showAddPersonnelModal,
  assignmentBusy = false, assignmentMessage = '', assignmentLabel = 'Xác nhận điều chuyển', assignmentPending = false, assignmentCompared = false, onCancel,
  assignmentBlockedReason = '', currentPrimaryPmId = '', currentPrimaryPmName = '', assignmentDateError = '', assignmentReasonError = '',
  invitationBusy = false,
  blockedReason = '',
  setShowAddPersonnelModal,
  addPersonnelTab,
  setAddPersonnelTab,
  newPersonnelName,
  setNewPersonnelName,
  newPersonnelEmail,
  setNewPersonnelEmail,
  newPersonnelPhone,
  setNewPersonnelPhone,
  newPersonnelRole,
  setNewPersonnelRole,
  newPersonnelProjectIds,
  toggleNewPersonnelProject,
  selectAllNewPersonnelProjects,
  clearAllNewPersonnelProjects,
  assignExistingUserId,
  setAssignExistingUserId,
  assignExistingProjectIds,
  toggleAssignExistingProject,
  clearAllAssignExistingProjects,
  usersList,
  projectsList,
  assignEffectiveFrom,
  setAssignEffectiveFrom,
  assignReason,
  setAssignReason,
  handleAddPersonnelSubmit,
}) => {
  if (!showAddPersonnelModal) return null

  const isPmRole = newPersonnelRole === RoleCode.PROJECT_MANAGER

  // Invitation acceptance creates non-primary memberships, including PM.
  const isProjectLockedForNewPm = (p: { id: string }) => !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(p.id)

  // Chọn tất cả các dự án hợp lệ cho nhân sự mới (bỏ qua những dự án đã có PM)
  const handleSelectAllValidNewProjects = () => {
    if (isPmRole) {
      const validIds = projectsList.filter((p) => !isProjectLockedForNewPm(p)).map((p) => p.id)
      validIds.forEach((id) => {
        if (!newPersonnelProjectIds.includes(id)) toggleNewPersonnelProject(id)
      })
    } else {
      selectAllNewPersonnelProjects()
    }
  }

  // Tìm thông tin của nhân sự đang được chọn trong tab Điều chuyển
  const selectedExistingUser = usersList.find((u) => u.id === assignExistingUserId)
  const isAssigningPm = selectedExistingUser?.role === RoleCode.PROJECT_MANAGER

  // Tìm dự án được chọn trong tab Điều chuyển PM
  const selectedTargetProject = projectsList.find((p) => p.id === assignExistingProjectIds[0])


  const modalTitle =
    addPersonnelTab === 'NEW'
      ? 'Gửi thư mời kích hoạt nhân sự mới (API-032)'
      : 'Đổi PM chính'
  const modalSub =
    addPersonnelTab === 'NEW'
      ? 'Cấp quyền truy cập hệ thống bảo hành & sửa chữa đường bộ'
      : 'Cập nhật phân công PM chính của dự án'

  return (
    <PageModalSlot
      isOpen={showAddPersonnelModal}
      onClose={onCancel || (() => setShowAddPersonnelModal(false))}
      breadcrumbs={[
        { label: 'Nhân sự & Phân quyền' },
        { label: modalTitle }
      ]}
      title={modalTitle}
      subtitle={modalSub}
      backLabel="Quay lại danh sách nhân sự"
    >
      <div className="rg-holo-card flex flex-col overflow-hidden">
        {/* Tab Switcher */}
        <div className="px-6 pt-5 pb-3 border-b border-white/10">
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            <ArcButton
              type="button"
              size="sm"
              variant={addPersonnelTab === 'NEW' ? 'primary' : 'secondary'}
              onClick={() => setAddPersonnelTab('NEW')}
              className="gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Gửi thư mời nhân sự mới</span>
            </ArcButton>
            <ArcButton
              type="button"
              size="sm"
              variant={addPersonnelTab === 'ASSIGN' ? 'primary' : 'secondary'}
              onClick={() => setAddPersonnelTab('ASSIGN')}
              className="gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Điều chuyển nhân sự hiện có</span>
            </ArcButton>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleAddPersonnelSubmit} className="min-h-0 min-w-0 flex-1 flex flex-col text-xs"><div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-3.5 text-xs">
          {(blockedReason || assignmentMessage)&&<p role={blockedReason?'alert':'status'} className="text-slate-600">{blockedReason || assignmentMessage}</p>}
          <fieldset disabled={addPersonnelTab === 'NEW' ? invitationBusy : !!blockedReason || assignmentBusy || assignmentPending} className="border-0 p-0 m-0 min-w-0 space-y-3.5">
          {addPersonnelTab === 'NEW' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">
                    Họ và tên nhân sự: <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    disabled
                    title="Người nhận nhập họ tên khi chấp nhận lời mời."
                    placeholder="Người nhận nhập khi chấp nhận lời mời"
                    value={newPersonnelName}
                    onChange={(e) => setNewPersonnelName(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-[var(--text-secondary)]">
                    Email công vụ nhận thư mời: <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="nam.nguyen@hoanghai-infra.vn"
                    value={newPersonnelEmail}
                    onChange={(e) => setNewPersonnelEmail(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-mono text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-[var(--text-secondary)]">Số điện thoại liên hệ:</label>
                  <input
                    type="text"
                    disabled
                    title="Điện thoại được cập nhật qua luồng riêng sau khi kích hoạt; DTO nhận lời mời không có điện thoại."
                    placeholder="Cập nhật sau khi kích hoạt tài khoản"
                    value={newPersonnelPhone}
                    onChange={(e) => setNewPersonnelPhone(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-mono text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-[var(--text-secondary)]">
                    Vai trò phân quyền: <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={newPersonnelRole}
                    onChange={(e) => setNewPersonnelRole(e.target.value as RoleCode)}
                    className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer"
                  >
                    <option value={RoleCode.PROJECT_MANAGER}>PROJECT_MANAGER (Chỉ huy trưởng PM)</option>
                    <option value={RoleCode.DRONE_OPERATOR}>DRONE_OPERATOR (Phi công UAV / Kỹ sư Drone)</option>
                    <option value={RoleCode.REPAIR_CREW}>REPAIR_CREW (Đội thi công hiện trường)</option>
                  </select>
                </div>
              </div>

              {/* Phân công dự án ban đầu (Khóa dự án đã có PM) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                    <label className="font-semibold text-[var(--foreground)]">
                      Dự án bảo hành phụ trách ban đầu:
                    </label>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--surface-subtle)] text-[var(--text-secondary)] text-[10px] font-bold border border-[var(--border)]">
                      {`Đã chọn: ${newPersonnelProjectIds.length} / ${projectsList.length} dự án`}
                    </span>
                  </div>

                  {projectsList.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllValidNewProjects}
                        className="text-[11px] text-[var(--accent-ink)] hover:underline font-bold cursor-pointer"
                      >
                        Chọn tất cả
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={clearAllNewPersonnelProjects}
                        className="text-[11px] text-slate-500 hover:text-slate-700 font-semibold hover:underline cursor-pointer"
                      >
                        Bỏ chọn
                      </button>
                    </div>
                  )}
                </div>

                {projectsList.length === 0 ? (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-center text-[11px]">
                    Đang tải danh sách dự án...
                  </div>
                ) : (
                  <>
                    <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2 space-y-1.5 divide-y divide-slate-100">
                      {projectsList.map((p) => {
                        const isChecked = newPersonnelProjectIds.includes(p.id)
                        const isLocked = isProjectLockedForNewPm(p)

                        return (
                          <div
                            key={p.id}
                            onClick={() => {
                              if (!isLocked) toggleNewPersonnelProject(p.id)
                            }}
                            className={`flex items-start gap-2.5 p-2 rounded-lg transition ${
                              isLocked
                                ? 'bg-[var(--surface-muted)] border border-[var(--border)] opacity-60 cursor-not-allowed'
                                : isChecked
                                ? 'bg-[var(--selected-bg)] border border-[var(--accent-border)] cursor-pointer'
                                : 'bg-[var(--surface-raised)] hover:bg-[var(--hover-bg)] border border-transparent cursor-pointer'
                            }`}
                          >
                            <div className="pt-0.5 text-[var(--accent-ink)]">
                              {isLocked ? (
                                <Lock className="w-4 h-4 text-[var(--text-muted)]" />
                              ) : isChecked ? (
                                <CheckSquare className="w-4 h-4 text-[var(--accent-ink)]" />
                              ) : (
                                <Square className="w-4 h-4 text-[var(--text-muted)]" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {p.code && (
                                  <span className="font-mono font-bold text-slate-900 text-[11px]">
                                    {p.code}
                                  </span>
                                )}
                                <span className="text-slate-700 font-medium truncate">
                                  {p.name}
                                </span>
                                {isLocked ? (
                                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-medium">
                                    ⛔ Đã có PM: {p.pm_name} (Khóa)
                                  </span>
                                ) : isPmRole && !p.pm_user_id ? (
                                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-medium">
                                    ✓ Trống PM
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                  </>
                )}
              </div>

            </>
          ) : (
            /* TAB ĐIỀU CHUYỂN NHÂN SỰ HIỆN CÓ */
            <>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">
                  PM tiếp quản: <span className="text-rose-600">*</span>
                </label>
                <select
                  value={assignExistingUserId}
                  onChange={(e) => setAssignExistingUserId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer"
                >
                  <option value="">Chọn PM tiếp quản</option>
                  {usersList
                    .filter((u) => u.role === RoleCode.PROJECT_MANAGER && u.status === 'ACTIVE' && u.id !== (currentPrimaryPmId || selectedTargetProject?.pm_user_id))
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name}
                      </option>
                    ))}
                </select>
              </div>

              {/* Nếu nhân sự là PM: Điều chuyển tiếp quản làm PM chính (API-113) */}
              {isAssigningPm ? (
                <div className="space-y-3">

                  <div className="space-y-1">
                    <label className="font-semibold text-slate-700">
                      Dự án: <span className="text-rose-600">*</span>
                    </label>
                    <select
                      required
                      value={assignExistingProjectIds[0] || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        if (val) {
                          toggleAssignExistingProject(val)
                        } else {
                          clearAllAssignExistingProjects()
                        }
                      }}
                      className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] cursor-pointer"
                    >
                      <option value="" disabled>
                        Chọn dự án
                      </option>
                      {projectsList.map((p) => {
                        const isAlreadyPmOfThisProject = p.pm_user_id === selectedExistingUser?.id
                        if (isAlreadyPmOfThisProject) {
                          return (
                            <option key={p.id} value={p.id} disabled className="text-slate-400 bg-slate-100 font-normal">
                              {p.code ? `${p.code} — ` : ''}{p.name} (Đã là PM chính)
                            </option>
                          )
                        }

                        return (
                          <option key={p.id} value={p.id}>
                            {p.code ? `${p.code} — ` : ''}{p.name}{' '}
                          </option>
                        )
                      })}
                    </select>
                  </div>

                  <p className="text-xs text-slate-700">PM chính hiện tại: {currentPrimaryPmName||selectedTargetProject?.pm_name||'Chưa đọc được'} → PM tiếp quản: {selectedExistingUser?.full_name||'Chưa chọn'}</p>
                  <p className="text-[11px] text-slate-500">Quyền khác của PM cũ còn phụ thuộc vào phân công hiệu lực.</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="font-semibold text-slate-700">Ngày hiệu lực (UTC):</label>
                      <input
                        type="date"
                        aria-label="Ngày hiệu lực"
                        aria-invalid={!!assignmentDateError}
                        value={assignEffectiveFrom || ''}
                        onChange={(e) => setAssignEffectiveFrom?.(e.target.value)}
                        className="w-full h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                      {assignmentDateError&&<p role="alert" className="text-rose-700">{assignmentDateError}</p>}
                    </div>
                    <div className="space-y-1">
                      <label className="font-semibold text-[var(--text-secondary)]">Lý do điều chuyển:</label>
                      <input
                        type="text"
                        aria-label="Lý do điều chuyển"
                        aria-invalid={!!assignmentReasonError}
                        value={assignReason || ''}
                        onChange={(e) => setAssignReason?.(e.target.value)}
                        placeholder="VD: Quyết định điều chuyển tuyến của Ban giám đốc"
                        className="w-full h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                      />
                      {assignmentReasonError&&<p role="alert" className="text-rose-700">{assignmentReasonError}</p>}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-[var(--text-muted)]">Chọn PM tiếp quản để đọc phân công hiện tại và chọn dự án.</p>
              )}
            </>
          )}

          </fieldset>
          {addPersonnelTab==='ASSIGN'&&assignmentBlockedReason&&!assignmentDateError&&!assignmentReasonError&&<p role="alert" className="text-xs text-rose-700">{assignmentBlockedReason}</p>}
          </div>
          <div className="shrink-0 px-6 py-4 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)]">
            <ArcButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onCancel || (() => setShowAddPersonnelModal(false))}
            >
              {assignmentCompared ? 'Bỏ ý định cũ và đóng' : 'Hủy'}
            </ArcButton>
            <ArcButton
              type="submit"
              size="sm"
              loading={addPersonnelTab === 'NEW' ? invitationBusy : assignmentBusy}
              disabled={!!blockedReason || assignmentBusy || addPersonnelTab === 'ASSIGN' && !!assignmentBlockedReason || addPersonnelTab === 'NEW' && invitationBusy ||
                addPersonnelTab === 'ASSIGN' &&
                (!assignExistingUserId ||
                  (selectedExistingUser?.role === RoleCode.PROJECT_MANAGER &&
                    assignExistingProjectIds.length === 0))
              }
              className="gap-1.5"
            >
              {addPersonnelTab === 'NEW' ? (
                <>
                  <Send className="w-4 h-4" />
                  <span>Gửi lời mời kích hoạt</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>{assignmentLabel}</span>
                </>
              )}
            </ArcButton>
          </div>
        </form>
      </div>
    </PageModalSlot>
  )
}
