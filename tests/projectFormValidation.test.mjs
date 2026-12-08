import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ts from 'typescript'

const read = (rel) => readFile(new URL(`../${rel}`, import.meta.url), 'utf8')

async function loadTsModule(rel) {
  const source = await read(rel)
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const encoded = Buffer.from(outputText, 'utf8').toString('base64')
  return import(`data:text/javascript;base64,${encoded}`)
}

test('extractServerFieldErrors maps ASP.NET Core ProblemDetails errors (valid, prefixed, empty, malformed)', async () => {
  const { extractServerFieldErrors, formatViDateShort } = await loadTsModule('src/utils/serverValidation.ts')

  const aliases = {
    code: ['code', 'projectCode'],
    name: ['name'],
    warrantyEndDate: ['warrantyEndDate'],
    handoverFile: ['handoverFileIds', 'fileId'],
  }

  // Case 1: ASP.NET Core HttpValidationProblemDetails with PascalCase, $. prefix, request. prefix, array index
  const mapped = extractServerFieldErrors(
    {
      response: {
        status: 400,
        data: {
          errors: {
            Code: ['Mã dự án đã tồn tại trong hệ thống.'],
            '$.Name': ['Tên dự án không được để trống.'],
            'request.WarrantyEndDate': ['Ngày hết hạn bảo hành không hợp lệ.'],
            'handover.fileId[0]': ['Tệp bàn giao không tồn tại.'],
            UnknownServerField: ['Lỗi trường không ánh xạ.'],
          },
        },
      },
    },
    aliases,
  )
  assert.deepEqual(mapped, {
    code: 'Mã dự án đã tồn tại trong hệ thống.',
    name: 'Tên dự án không được để trống.',
    warrantyEndDate: 'Ngày hết hạn bảo hành không hợp lệ.',
    handoverFile: 'Tệp bàn giao không tồn tại.',
  })

  // Case 2: Empty / blank / null / non-object errors (boundary)
  assert.deepEqual(extractServerFieldErrors(null, aliases), {})
  assert.deepEqual(extractServerFieldErrors(new Error('Network error'), aliases), {})
  assert.deepEqual(extractServerFieldErrors({ response: { data: { errors: { Code: ['   ', ''] } } } }, aliases), {})
  assert.deepEqual(extractServerFieldErrors({ response: { data: { errors: ['invalid'] } } }, aliases), {})

  // Case 3: Date formatter
  assert.equal(formatViDateShort('2026-12-03'), '03/12/2026')
  assert.equal(formatViDateShort(''), '')
  assert.equal(formatViDateShort(null), '')
})

test('Project Management forms enforce Backend DTO boundaries, required/optional labels, inline errors, and server error mapping', async () => {
  const [createModal, editModal, closeModal, locality, construction, renew, warranty, coverage] = await Promise.all([
    read('src/pages/(pm)/projects/CreateProjectModal.tsx'),
    read('src/pages/(pm)/projects/EditProjectModal.tsx'),
    read('src/pages/(pm)/projects/CloseProjectModal.tsx'),
    read('src/pages/(pm)/project-overview/ProjectLocalityCard.tsx'),
    read('src/pages/(pm)/project-overview/ProjectConstructionCard.tsx'),
    read('src/pages/(pm)/project-overview/ProjectRenewScopeCard.tsx'),
    read('src/pages/(pm)/project-overview/ProjectWarrantyCard.tsx'),
    read('src/pages/(pm)/fast-track/CoverageDocumentUpload.tsx'),
  ])

  // CreateProjectModal: DTO maxLength 50 / 255, optional marker, inline errors, noValidate submit
  assert.match(createModal, /Khu vực địa bàn quản lý \(tùy chọn\)/)
  assert.match(createModal, /maxLength=\{50\}/)
  assert.match(createModal, /maxLength=\{255\}/)
  assert.match(createModal, /<form noValidate onSubmit=\{handleFormSubmit\}/)
  assert.match(createModal, /fieldErrors\./)

  // EditProjectModal: optional marker, inline error, server mapping, submit guard
  assert.match(editModal, /Địa bàn \(tùy chọn\)/)
  assert.match(editModal, /extractServerFieldErrors/)
  assert.match(editModal, /useSubmitGuard/)
  assert.match(editModal, /Vui lòng nhập tên dự án\./)

  // CloseProjectModal: server error mapping & clear on edit
  assert.match(closeModal, /extractServerFieldErrors/)
  assert.match(closeModal, /setServerReasonError/)

  // ProjectLocalityCard: optional locality <= 500, required reason <= 1000, aria-invalid, server mapping
  assert.match(locality, /Địa bàn mới \(tùy chọn\)/)
  assert.match(locality, /locality\.length > 500/)
  assert.match(locality, /reason\.length > 1000/)
  assert.match(locality, /extractServerFieldErrors/)
  assert.match(locality, /aria-invalid/)

  // ProjectConstructionCard: required/optional markers, reason <= 2000, files <= 100, server mapping
  assert.match(construction, /Minh chứng bổ sung \(tùy chọn\)/)
  assert.match(construction, /reason\.length > 2000/)
  assert.match(construction, /selected\.length > 100/)
  assert.match(construction, /extractServerFieldErrors/)

  // ProjectRenewScopeCard: all 4 required fields with inline errors & DTO limits 4000/2000, server mapping
  assert.match(renew, /scope\.length > 4000/)
  assert.match(renew, /basis\.length > 2000/)
  assert.match(renew, /reason\.length > 2000/)
  assert.match(renew, /extractServerFieldErrors/)

  // ProjectWarrantyCard: inline RgDatePicker errors, optional terms, server mapping
  assert.match(warranty, /Điều khoản \(tùy chọn\)/)
  assert.match(warranty, /extractServerFieldErrors/)
  assert.match(warranty, /error=\{i === 0 \? warrantyStartError : warrantyEndError\}/)

  // CoverageDocumentUpload: client PDF validation + submit guard
  assert.match(coverage, /validateHandoverFile/)
  assert.match(coverage, /useSubmitGuard/)
})
