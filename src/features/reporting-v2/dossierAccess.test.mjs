import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  entryPoints: ['src/features/reporting-v2/dossierAccess.ts'],
  bundle: true, format: 'esm', write: false,
})
const { hasProjectDossierAccess } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('global supervisor rights do not grant a project dossier', () => {
  const members = [{ userId: 'pm', status: 'ACTIVE' }, { userId: 'sup', status: 'ENDED' }]
  assert.equal(hasProjectDossierAccess(members, 'sup'), false)
  assert.equal(hasProjectDossierAccess(members, undefined), false)
  assert.equal(hasProjectDossierAccess([], 'pm'), false)
})

test('active actor can open project dossier independently of roster order', () => {
  assert.equal(hasProjectDossierAccess([{ userId: 'pm', status: 'ACTIVE' }, { userId: 'SUP', status: 'ACTIVE' }], 'sup'), true)
})
