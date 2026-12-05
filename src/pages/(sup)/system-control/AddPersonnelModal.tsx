import React, { useState } from 'react'
import { UserPlus, Mail, UserCheck, Send, CheckSquare, Square, FolderKanban, Lock } from 'lucide-react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { RgDatePicker, RgInput, RgSelect, StickyFormFooter } from '../../../components/ui/FormControls'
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
        <div className="px-6 pt-5 pb-3 border-b border-[var(--border-subtle)]">
          <Tabs value={addPersonnelTab} onValueChange={(v) => setAddPersonnelTab(v as 'NEW' | 'ASSIGN')}>
            <TabsList>
              <TabsTrigger value="NEW">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  <span>Gửi thư mời nhân sự mới</span>
                </span>
              </TabsTrigger>
              <TabsTrigger value="ASSIGN">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Điều chuyển nhân sự hiện có</span>
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Form Body */}
        <form onSubmit={handleAddPersonnelSubmit} className="min-h-0 min-w-0 flex-1 flex flex-col text-xs"><div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-3.5 text-xs">
          {(blockedReason || assignmentMessage)&&<p role={blockedReason?'alert':'status'} className="text-[var(--text-secondary)]">{blockedReason || assignmentMessage}</p>}
          <fieldset disabled={addPersonnelTab === 'NEW' ? invitationBusy : !!blockedReason || assignmentBusy || assignmentPending} className="border-0 p-0 m-0 min-w-0 space-y-3.5">
          {addPersonnelTab === 'NEW' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <RgInput
                  label="Họ và tên nhân sự"
                  required
                  disabled
                  title="Người nhận nhập họ tên khi chấp nhận lời mời."
                  placeholder="Người nhận nhập khi chấp nhận lời mời"
                  value={newPersonnelName}
                  onValueChange={setNewPersonnelName}
                />
                <RgInput
                  label="Email công vụ nhận thư mời"
                  type="email"
                  required
                  placeholder="nam.nguyen@hoanghai-infra.vn"
                  value={newPersonnelEmail}
                  onValueChange={setNewPersonnelEmail}
                  className="font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <RgInput
                  label="Số điện thoại liên hệ"
                  disabled
                  title="Điện thoại được cập nhật qua luồng riêng sau khi kích hoạt; DTO nhận lời mời không có điện thoại."
                  placeholder="Cập nhật sau khi kích hoạt tài khoản"
                  value={newPersonnelPhone}
                  onValueChange={setNewPersonnelPhone}
                  className="font-mono"
                />
                <RgSelect
                  label="Vai trò phân quyền"
                  required
                  value={newPersonnelRole}
                  onValueChange={(v) => setNewPersonnelRole(v as RoleCode)}
                  options={[
                    { value: RoleCode.PROJECT_MANAGER, label: 'PROJECT_MANAGER (Chỉ huy trưởng PM)' },
                    { value: RoleCode.DRONE_OPERATOR, label: 'DRONE_OPERATOR (Phi công UAV / Kỹ sư Drone)' },
                    { value: RoleCode.REPAIR_CREW, label: 'REPAIR_CREW (Đội thi công hiện trường)' },
                  ]}
                />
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
                  <div className="p-3 bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl text-[var(--text-muted)] text-center text-[11px]">
                    Đang tải danh sách dự án...
                  </div>
                ) : (
                  <>
                    <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-2 space-y-1.5 divide-y divide-[var(--border-subtle)]">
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
                                  <span className="font-mono font-bold text-[var(--foreground)] text-[11px]">
                                    {p.code}
                                  </span>
                                )}
                                <span className="text-[var(--text-secondary)] font-medium truncate">
                                  {p.name}
                                </span>
                                {isLocked ? (
                                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-rose-500/15 text-[var(--danger)] border border-rose-500/25 font-medium">
                                    Đã có PM: {p.pm_name} (Khóa)
                                  </span>
                                ) : isPmRole && !p.pm_user_id ? (
                                  <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-[var(--success)] border border-emerald-500/25 font-medium">
                                    Trống PM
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
            <div className="space-y-4">
              <RgSelect
                label="PM tiếp quản"
                required
                value={assignExistingUserId}
                onValueChange={setAssignExistingUserId}
                placeholder="Chọn PM tiếp quản"
                options={[
                  { value: '', label: 'Chọn PM tiếp quản' },
                  ...usersList
                    .filter((u) => u.role === RoleCode.PROJECT_MANAGER && u.status === 'ACTIVE' && u.id !== (currentPrimaryPmId || selectedTargetProject?.pm_user_id))
                    .map((u) => ({ value: u.id, label: u.full_name })),
                ]}
              />

              {/* Nếu nhân sự là PM: Điều chuyển tiếp quản làm PM chính (API-113) */}
              {isAssigningPm ? (
                <div className="space-y-3">
                  <RgSelect
                    label="Dự án"
                    required
                    value={assignExistingProjectIds[0] || ''}
                    onValueChange={(val) => {
                      if (val) toggleAssignExistingProject(val)
                      else clearAllAssignExistingProjects()
                    }}
                    placeholder="Chọn dự án"
                    options={[
                      { value: '', label: 'Chọn dự án', disabled: true },
                      ...projectsList.map((p) => {
                        const isAlreadyPmOfThisProject = p.pm_user_id === selectedExistingUser?.id
                        return {
                          value: p.id,
                          disabled: isAlreadyPmOfThisProject,
                          label: `${p.code ? `${p.code} — ` : ''}${p.name}${isAlreadyPmOfThisProject ? ' (Đã là PM chính)' : ''}`,
                        }
                      }),
                    ]}
                  />

                  <p className="text-xs text-[var(--text-secondary)]">PM chính hiện tại: {currentPrimaryPmName||selectedTargetProject?.pm_name||'Chưa đọc được'} → PM tiếp quản: {selectedExistingUser?.full_name||'Chưa chọn'}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">Quyền khác của PM cũ còn phụ thuộc vào phân công hiệu lực.</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <RgDatePicker
                      label="Ngày hiệu lực (UTC)"
                      aria-label="Ngày hiệu lực"
                      value={assignEffectiveFrom || ''}
                      onValueChange={(val) => setAssignEffectiveFrom?.(val)}
                      error={assignmentDateError || undefined}
                    />
                    <RgInput
                      label="Lý do điều chuyển"
                      aria-label="Lý do điều chuyển"
                      value={assignReason || ''}
                      onValueChange={(val) => setAssignReason?.(val)}
                      placeholder="VD: Quyết định điều chuyển tuyến của Ban giám đốc"
                      error={assignmentReasonError || undefined}
                    />
                  </div>
                </div>
              ) : (
                <p className="text-[var(--text-muted)]">Chọn PM tiếp quản để đọc phân công hiện tại và chọn dự án.</p>
              )}
            </div>
          )}

          </fieldset>
          {addPersonnelTab==='ASSIGN'&&assignmentBlockedReason&&!assignmentDateError&&!assignmentReasonError&&<p role="alert" className="text-xs text-[var(--danger)]">{assignmentBlockedReason}</p>}
          </div>
          <StickyFormFooter className="mx-6 mb-5 mt-0">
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
          </StickyFormFooter>
        </form>
      </div>
    </PageModalSlot>
  )
}
