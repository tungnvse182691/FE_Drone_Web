import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/components/layout/officeProjectScope.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'esm' })
const { readOfficeProjectIds, projectSwitchPath, projectNavigationPath, filterOfficeProjects } =
  await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))

test('guards explicit projects without treating route resource IDs as project IDs', () => {
  assert.deepEqual(readOfficeProjectIds('/pm/projects/road-1/alignment', '?layoutId=layout-1'), ['road-1'])
  assert.deepEqual(readOfficeProjectIds('/sup/proposals/package-1', '?projectId=road-2'), ['road-2'])
  assert.deepEqual(readOfficeProjectIds('/pm/field-tasks', '?projectId=road-1&taskProjectId=road-2'), ['road-1', 'road-2'])
  assert.deepEqual(readOfficeProjectIds('/PM/SURVEYS/CREATE', '?project=road-1'), ['road-1'])
  assert.deepEqual(readOfficeProjectIds('/sup/surveys', '?flightProject=ALL'), [])
  assert.deepEqual(readOfficeProjectIds('/pm/surveys/mission-1', '?projectId=ALL'), [])
})

test('notification links follow the header scope and drop stale selection on switch', () => {
  assert.equal(projectNavigationPath('/pm/notifications', 'new'), '/pm/notifications?projectId=new')
  assert.equal(projectSwitchPath('/sup/notifications', '?projectId=old&cursor=stale', 'new'), '/sup/notifications?projectId=new')
  assert.equal(projectSwitchPath('/pm/notifications', '?projectId=old', ''), '/pm/notifications')
})

test('switching project clears resource IDs and cursors while keeping portable filters', () => {
  assert.equal(projectSwitchPath('/pm/field-tasks', '?projectId=old&tab=tasks&taskId=t1&taskProjectId=old&cursor=c1', 'new'), '/pm/field-tasks?tab=tasks&projectId=new')
  assert.equal(projectSwitchPath('/sup/acceptance/batch-1', '?projectId=old&status=PENDING', ''), '/sup/acceptance?status=PENDING')
  assert.equal(projectSwitchPath('/sup/projects/old/alignment', '?layoutId=old', 'new'), '/sup/projects/new/alignment')
  assert.equal(projectSwitchPath('/pm/surveys/mission-1', '?flightView=MONTH&flightProject=old&det=old', 'new'), '/pm/surveys?flightView=MONTH&flightProject=new')
  assert.equal(projectSwitchPath('/pm/dashboard', '', 'new'), '/pm/dashboard?projectId=new')
  assert.equal(projectSwitchPath('/sup/dashboard', '?projectId=old&cursor=next', ''), '/sup/dashboard')
})

test('navigation carries scope into routes with existing project inputs', () => {
  assert.equal(projectNavigationPath('/pm/surveys?flightView=list', 'road-1'), '/pm/surveys?flightView=list&flightProject=road-1')
  assert.equal(projectNavigationPath('/sup/field-tasks', 'road-1'), '/sup/field-tasks?projectId=road-1')
  assert.equal(projectNavigationPath('/pm/alignment', 'road-1'), '/pm/projects/road-1/alignment')
  assert.equal(projectNavigationPath('/sup/dashboard', 'road-1'), '/sup/dashboard?projectId=road-1')
})

test('search handles empty and single results, and ten projects with duplicate accented names', () => {
  const projects = Array.from({ length: 10 }, (_, index) => ({
    projectId: String(index), projectCode: `CT-${index}`, name: 'Đường Số Ba',
  }))
  assert.deepEqual(filterOfficeProjects([], ''), [])
  assert.deepEqual(filterOfficeProjects(projects.slice(0, 1), 'duong so ba'), projects.slice(0, 1))
  assert.equal(filterOfficeProjects(projects, '').length, 10)
  assert.deepEqual(filterOfficeProjects(projects, 'ct-9'), [projects[9]])
})

test('dashboard keeps calendar filters and personnel retains the project when switching', () => {
  assert.equal(projectSwitchPath('/pm/dashboard', '?projectId=a&day=2026-12-17&period=month&cursor=old', 'b'), '/pm/dashboard?period=month&day=2026-12-17&projectId=b')
  assert.equal(projectNavigationPath('/pm/personnel', 'b'), '/pm/personnel?projectId=b')
  assert.equal(projectSwitchPath('/pm/personnel', '?projectId=b&memberId=old', 'c'), '/pm/personnel?projectId=c')
})

test('changing a flight project keeps the mission list and drops project-specific filters', () => {
  const search = '?flightMode=b6&flightProject=old&missionSearch=An&missionState=OFFERED&missionOperator=o&missionRoute=r&surveyRouteVersion=v&surveyStationM=0&cursor=c'
  assert.equal(projectSwitchPath('/pm/surveys', search, 'new'),
    '/pm/surveys?flightMode=b6&missionState=OFFERED&missionSearch=An&flightProject=new')
})

test('switching a flight detail opens a clean AI queue for the new project', () => {
  assert.equal(projectSwitchPath('/pm/drone-mission/old', '?mode=b6&projectId=a&legId=x&candidateId=y', 'b'),
    '/pm/drone-mission?mode=b6&projectId=b')
  assert.equal(projectSwitchPath('/pm/drone-mission', '?mode=b6&projectId=b', ''), '/pm/drone-mission?mode=b6')
})

test('calendar and policy shortcuts preserve project scope without carrying a pinned draft across projects', () => {
  assert.equal(projectNavigationPath('/pm/dashboard#work-calendar', 'new'), '/pm/dashboard?projectId=new#work-calendar')
  assert.equal(projectNavigationPath('/pm/field-tasks?view=policy', 'new'), '/pm/field-tasks?view=policy&projectId=new')
  assert.equal(projectSwitchPath('/pm/field-tasks', '?view=policy&draftId=old', 'new'), '/pm/field-tasks?view=policy&projectId=new')
})

test('PM and Supervisor reporting, audit and offline screens receive the header project', () => {
  for (const role of ['pm', 'sup']) {
    for (const section of ['reports', 'risk-analytics', 'audit-trail', 'rpt-10', 'offline', 'conflict-center']) {
      const route = '/' + role + '/' + section
      assert.equal(projectNavigationPath(route, 'new'), route + '?projectId=new')
      assert.equal(projectSwitchPath(route, '?projectId=old&cursor=stale', 'new'), route + '?projectId=new')
    }
  }
})

test('switching projects retains the results list and clears the previous task and cursor', () => {
  assert.equal(projectSwitchPath('/pm/fast-track', '?view=results&taskId=old&cursor=expired', 'new'),
    '/pm/fast-track?view=results&projectId=new')
})
