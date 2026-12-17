import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL('../src/pages/' + path, import.meta.url), 'utf8')

test('account email remains focusable and read-only in both editors', async () => {
  for (const page of ['(pm)/ProfilePage.tsx', '(sup)/system-control/EditUserModal.tsx']) {
    const email = (await read(page)).match(/type="email"[\s\S]*?\/>/)?.[0]
    assert.match(email, /\breadOnly\b/, page)
    assert.doesNotMatch(email, /\bdisabled\b|\bonValueChange\b/, page)
  }
})

test('three-part admin list filters are staged in a dialog before applying', async () => {
  for (const page of ['(sup)/system-control/AccountsTab.tsx', '(sup)/DroneRegistry.tsx']) {
    const source = await read(page)
    assert.match(source, /<ControlFilterDialog[\s\S]*?onApply=/, page)
    assert.match(source, /<\/ControlFilterDialog>/, page)
  }
})

test('same-scope report navigation precedes project report content', async () => {
  const source = await read('(sup)/risk-analytics/ReportingMenu.tsx')
  assert.ok(source.indexOf('<ReportNavigation') < source.indexOf('<DossierMenuPanel'))
})

test('Drone editor opens a history entry so browser Back returns to the filtered list', async () => {
  const source = await read('(sup)/DroneRegistry.tsx')
  assert.match(source, /location\.state\?\.dronePopup/)
  assert.match(source, /function open\([\s\S]*?navigate\([\s\S]*?dronePopup/)
  assert.match(source, /navigate\(-1\)/)
})

test('personnel editing keeps the directory in browser history', async () => {
  const source = await read('(sup)/PersonnelManagement.tsx')
  assert.match(source, /location\.state\?\.personnelEditor/)
  assert.match(source, /handleOpenEdit=\{openEditor\}/)
  assert.match(source, /userToEdit=\{inEditor \? p\.userToEdit : null\}/)
})

test('dossier history opens a scoped detail subpage and leaves the list in history', async () => {
  const source = await read('(sup)/risk-analytics/DossierMenuPanel.tsx')
  assert.match(source, /params\.get\('exportId'\)/)
  assert.match(source, /state=\{\{ exportList: true \}\}/)
  assert.match(source, /!selected && <>[\s\S]*?<ol className="office-export-list"/)
})
