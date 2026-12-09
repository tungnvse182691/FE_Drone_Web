import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

async function loadTsModule(relativePath, preamble = '') {
  const source = await readFile(new URL(relativePath, import.meta.url), 'utf8')
  const stripped = source.replace(/^import .+$/gm, '')
  const { code } = await transform(preamble + '\n' + stripped, { loader: 'ts', format: 'esm' })
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

test('Notification localization translates known English BE templates and preserves user text', async () => {
  const mod = await loadTsModule('../src/pages/(pm)/notifications/notificationLabels.ts')

  const deadline = mod.localizeNotificationMessage('A business deadline has passed. This notification does not approve or close any work.')
  assert.equal(deadline.text, 'Đã quá hạn xử lý. Thông báo này không tự động phê duyệt hoặc đóng công việc.')
  assert.equal(deadline.isLocalized, true)

  const awaitingReview = mod.localizeNotificationMessage('A task submission is awaiting project manager review.')
  assert.equal(awaitingReview.text, 'Kết quả nhiệm vụ đang chờ Chỉ huy trưởng thẩm định.')
  assert.equal(awaitingReview.isLocalized, true)

  const digestRecovery = mod.localizeNotificationMessage(
    '1 review duties pending at recovery 2026-12-07T02:00:04.5988604+00:00; latest Monday period 2026-12-07T02:00:00.0000000+00:00. Digest d092498b-8145-44e5-bbcb-227976b0f4eb.',
  )
  assert.equal(digestRecovery.text, 'Có 1 yêu cầu thẩm duyệt tồn đọng cần xử lý trong kỳ tóm tắt tuần.')
  assert.equal(digestRecovery.isLocalized, true)

  // User-entered or already-Vietnamese text must be preserved verbatim
  const userText = 'Đội trưởng Nguyễn Văn A đã ghi chú: cần bổ sung ảnh đo chênh cao tấm tại Km 0.50.'
  const preserved = mod.localizeNotificationMessage(userText)
  assert.equal(preserved.text, userText)
  assert.equal(preserved.isLocalized, false)
  assert.equal(mod.localizeNotificationMessage('').text, 'Chưa có nội dung thông báo.')
})

test('Retention labels localize evaluation status, eligibility, classification and reason codes', async () => {
  const mod = await loadTsModule('../src/pages/(sup)/system-control/retentionReasonLabels.ts')

  assert.equal(mod.retentionEvalStatusLabel('COMPLETE'), 'Đã hoàn tất đánh giá')
  assert.equal(mod.retentionEvalStatusLabel('PENDING'), 'Đang chờ đánh giá')
  assert.equal(mod.retentionEligibilityLabel('WAITING_RETENTION_BASIS'), 'Chờ xác nhận căn cứ lưu trữ')
  assert.equal(mod.retentionEligibilityLabel('RETAINED'), 'Đang trong thời hạn lưu trữ')
  assert.equal(mod.retentionClassificationLabel('EVIDENCE'), 'Tệp bằng chứng')
  assert.equal(mod.retentionClassificationLabel('HANDOVER'), 'Biên bản bàn giao')

  const unconfirmed = mod.describeRetentionReason('BASIS_UNCONFIRMED')
  assert.ok(unconfirmed.text && unconfirmed.text.includes('chưa được xác nhận'))
  const stale = mod.describeRetentionReason('BASIS_STALE')
  assert.ok(stale.text && stale.text.includes('cập nhật lại'))
  const unknown = mod.describeRetentionReason('UNKNOWN_FUTURE_CODE')
  assert.equal(unknown.text, null)
})

test('Defect catalog localization translates the 6 default defect types while preserving custom entries and machine codes', async () => {
  const source = await readFile(new URL('../src/pages/(sup)/system-control/DefectTypeAdminPanel.tsx', import.meta.url), 'utf8')
  const start = source.indexOf('const DEFAULT_DEFECT_VI')
  const end = source.indexOf('export const DefectTypeAdminPanel')
  assert.ok(start > 0 && end > start, 'Expected localizeDefectType helper in DefectTypeAdminPanel.tsx')
  const snippet = source.slice(start, end)
  const { code } = await transform(snippet, { loader: 'ts', format: 'esm' })
  const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

  const pothole = mod.localizeDefectType('POTHOLE', 'Pothole', 'Surface pothole defect')
  assert.equal(pothole.name, 'Ổ gà')
  assert.ok(pothole.description.includes('Hố bong bật'))

  const alligator = mod.localizeDefectType('ALLIGATOR_CRACK', 'Alligator Crack', '')
  assert.equal(alligator.name, 'Nứt da cá sấu')

  // Custom user-created defect type must stay untouched
  const custom = mod.localizeDefectType(
    'CUSTOM_EDGE_SPALL',
    'Vỡ mép tấm bê tông',
    'Người dùng tự định nghĩa theo dự án thực tế',
  )
  assert.equal(custom.name, 'Vỡ mép tấm bê tông')
  assert.equal(custom.description, 'Người dùng tự định nghĩa theo dự án thực tế')
})

test('5-module UX reorganization contracts are present in source', async () => {
  const [offlineSrc, notifSrc, dutySrc, navSrc, headerSrc, retentionModalSrc, basisFormSrc, defectTabSrc, reportingSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/OfflineCoordination.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/NotificationsHandoffHub.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/notifications/DutyPanel.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/config/navigationCore.ts', import.meta.url), 'utf8'),
    readFile(new URL('../src/components/layout/Header.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/system-control/ProjectRetentionDetailModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/system-control/RetentionBasisForm.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/system-control/DefectCatalogTab.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/risk-analytics/ReportingMenu.tsx', import.meta.url), 'utf8'),
  ])

  // 1. Offline Coordination: project selector + Acceptance/Proposals quick nav + member name resolution; NO UUID sync lookup or 42A handover
  assert.match(offlineSrc, /projectMembersQuery/)
  assert.match(offlineSrc, /\/acceptance/)
  assert.match(offlineSrc, /\/proposals/)
  assert.doesNotMatch(offlineSrc, /OfflineSyncResults/)
  assert.doesNotMatch(offlineSrc, /showLegacy42A/)
  assert.doesNotMatch(offlineSrc, /28\/11\/2026/)
  assert.doesNotMatch(offlineSrc, /FULL_SIGNED/)

  // 2. Notifications: renamed menu label + Header Bell uses shared localizeNotificationMessage + tabbed DutyPanel
  const bellSrc = await readFile(new URL('../src/components/layout/NotificationBell.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(navSrc, /label:\s*'Thông báo bàn giao'/)
  assert.doesNotMatch(headerSrc, /label:\s*'Thông báo bàn giao'/)
  assert.match(bellSrc, /localizeNotificationMessage/)
  assert.match(notifSrc, /localizeNotificationMessage/)
  assert.match(notifSrc, /Tiếp nhận (&|&amp;) Phân công nghiệp vụ/)
  assert.match(dutySrc, /<details/)

  // 3. Retention: strict isSupervisor gating + localized errors (no raw HTTP 403) + business obligation labels
  assert.match(retentionModalSrc, /isSupervisor/)
  assert.match(retentionModalSrc, /Kiểm tra lại điều kiện lưu trữ/)
  assert.match(retentionModalSrc, /retentionEvalStatusLabel/)
  assert.match(retentionModalSrc, /BR-45/)
  assert.doesNotMatch(basisFormSrc, /HTTP \$\{err\.response\.status\}/)
  assert.match(basisFormSrc, /Nghĩa vụ bảo hành/)
  const legalHoldCardSrc = await readFile(new URL('../src/pages/(sup)/system-control/LegalHoldCard.tsx', import.meta.url), 'utf8')
  assert.match(legalHoldCardSrc, /Chưa ghi nhận lệnh phong tỏa/)
  assert.doesNotMatch(legalHoldCardSrc, /Chưa xác định/)

  // 4. Defect Catalog: renamed header + immutable code badge in Vietnamese
  assert.match(defectTabSrc, /Danh mục loại hư hỏng mặt đường/)
  assert.match(defectTabSrc, /Mã kỹ thuật cố định/)

  // 5. KPI Reporting: completely removed Nguồn & lịch sử, Xuất hồ sơ, and Công cụ nâng cao from KPI screen
  assert.doesNotMatch(reportingSrc, /kpi-advanced-tools/)
  assert.doesNotMatch(reportingSrc, /DossierMenuPanel/)
  assert.doesNotMatch(reportingSrc, /Nguồn & lịch sử/)
  assert.doesNotMatch(reportingSrc, /Xuất hồ sơ/)

  // 6. Unify Repair Review into Nghiệm thu + Offline Devices rename + Retention Basis non-checkbox list
  const [fieldDetailSrc, closeoutSrc, criteriaSrc, invalidationSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/EvidenceCloseoutDetail.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/evidence-closeout/TechnicalCriteriaCard.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/api/services/repairQueryInvalidation.ts', import.meta.url), 'utf8'),
  ])
  assert.doesNotMatch(fieldDetailSrc, /reviewRepairTaskSubmission/)
  assert.match(fieldDetailSrc, /data-testid="repair-acceptance-redirect"/)
  assert.match(fieldDetailSrc, /Mở hồ sơ nghiệm thu/)
  assert.match(fieldDetailSrc, /isFastTrackRepair/)
  assert.match(closeoutSrc, /params\.get\('taskId'\)/)
  assert.match(criteriaSrc, /data-testid="acceptance-measurements"/)
  assert.match(criteriaSrc, /AFTER_ATTEMPT_BINDING_UNAVAILABLE/)
  assert.match(invalidationSrc, /'report-menu'/)
  assert.doesNotMatch(basisFormSrc, /<RgCheckbox/)
  assert.match(navSrc, /label:\s*'Thiết bị ngoại tuyến'/)
  assert.match(offlineSrc, /title="Thiết bị ngoại tuyến"/)
})
