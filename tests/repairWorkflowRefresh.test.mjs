import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { QueryClient } from '@tanstack/react-query'

const path = new URL('../src/api/services/repairQueryInvalidation.ts', import.meta.url)
const { code } = await transform(await readFile(path, 'utf8'), { loader: 'ts', format: 'cjs' })
const module = { exports: {} }
new Function('module', code)(module)
const { invalidateRepairWorkflow } = module.exports

test('a repair write expires the affected planning, coverage and task detail without expiring other scopes', () => {
  const client = new QueryClient()
  const relevant = [
    ['repair-packages', '2:pm:PROJECT_MANAGER', 'ALL', ['project', 'other']],
    ['repair-packages', '2:pm:PROJECT_MANAGER', 'project', ['project'], 'items', 'package', '1'],
    ['package-execution-times', 2, 'project', 'package', '1', '2:pm:PROJECT_MANAGER'],
    ['repair-package-planning', '2:pm:PROJECT_MANAGER', 'ALL', ['project', 'other'], 'package'],
    ['repair-package-coverage', '2:pm:PROJECT_MANAGER', 'project', ['project']],
    ['field-task-detail', 2, 'pm', 'PROJECT_MANAGER', 'project', 'task'],
    ['field-current-submission', 2, 'project', 'task', 'submission'],
  ]
  const irrelevant = [
    ['package-execution-times', 2, 'other', 'package', '1', '2:pm:PROJECT_MANAGER'],
    ['package-execution-times', 1, 'project', 'package', '1', '1:pm:PROJECT_MANAGER'],
    ['repair-package-planning', '2:pm:PROJECT_MANAGER', 'ALL', ['other']],
    ['repair-package-coverage', '2:another-pm:PROJECT_MANAGER', 'project', ['project']],
    ['field-task-detail', 2, 'pm', 'PROJECT_MANAGER', 'project', 'another-task'],
    ['field-current-submission', 1, 'project', 'task', 'submission'],
  ]
  for (const key of [...relevant, ...irrelevant]) client.setQueryData(key, {})

  invalidateRepairWorkflow(client, 2, 'pm', 'PROJECT_MANAGER', 'project', 'task')

  for (const key of relevant) assert.equal(client.getQueryState(key).isInvalidated, true, JSON.stringify(key))
  for (const key of irrelevant) assert.equal(client.getQueryState(key).isInvalidated, false, JSON.stringify(key))
  client.clear()
})
