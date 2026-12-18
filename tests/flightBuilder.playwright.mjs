// Run from the FE root with Playwright available via NODE_PATH. No API or tile traffic leaves the fixture.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createServer } from 'vite'
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await createServer({
  server: { host: '127.0.0.1', port: 5348, strictPort: true, https: false, open: false },
  plugins: [{ name: 'flight-fixture', enforce: 'pre', transform(_, id) {
    if (id.endsWith('/src/main.tsx')) return `
      import React from 'react'
      import { createRoot } from 'react-dom/client'
      import { createMemoryRouter, RouterProvider } from 'react-router-dom'
      import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
      import { useAuthStore } from './store/authStore'
      import { apiClient } from './api/client'
      import { pm12InfiniteQueryOptions } from './api/pm12'
      import { CreateFlightMission } from './pages/(pm)/create-survey/CreateFlightMission'
      import './components/arc/foundation.css'
      import './index.css'
      import './components/v2/dashboardShell.css'
      import './components/layout/officeLayout.css'
      const uid = n => '10000000-0000-4000-8000-' + String(n).padStart(12, '0')
      const projectId = uid(1), routeId = uid(2), userId = uid(3), missionId = uid(4)
      const session = [1, uid(5), 'PROJECT_MANAGER']
      useAuthStore.setState({ authEpoch: 1, isAuthenticated: true, user: { id: session[1], role: session[2] } })
      const cache = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
      const route = { routeId, routeName: 'Tuyến số 1', routeCode: 'T01', geometryVersion: uid(6),
        centerline: [[105.82,21.02],[105.90,21.045]],
        sections: [[0,2600,3],[2600,3400,4],[3400,9000,5]].map(([fromM,toM,widthM], i) => ({sectionId:uid(10+i),fromM,toM,widthM})) }
      cache.setQueryData(['project-catalog', ...session], [{id:projectId,name:'Dự án kiểm thử',code:'DA1'}, {id:uid(8),name:'Khác'}])
      cache.setQueryData(['b6-routes', ...session, projectId], [route, {routeId:uid(7)}])
      cache.setQueryData(['b6-route', ...session, projectId,routeId], route)
      cache.setQueryData(pm12InfiniteQueryOptions(session,'W40',{projectId,routeId,role:'OPERATOR',limit:50}).queryKey,
        { pages:[{items:[{userId,displayName:'Người lái thử'}]}],pageParams:[undefined] })
      window.offers = []
      apiClient.post = async (path, offer, config) => {
        window.offers.push({ path, offer, key:config.headers['Idempotency-Key'] })
        if (window.offers.length === 1) await new Promise((_,reject) => {window.disconnect = () => reject(new Error('Network Error'))})
        return {data: {missionId,routeId}}
      }
      apiClient.get = async () => ({data: {...window.offers[0].offer, missionId, route, version:'v1',
        clips:[], pendingStripReviews:[], coverage:[], missingLegIds:[], missingIntervals:[]},headers:{etag:'"v1"'}})
      const router = createMemoryRouter([{path:'/',element:<CreateFlightMission session={session} requestedProject={projectId}
        requestedRoute={routeId} verificationParams={new URLSearchParams()} />}, {path:'/pm/drone-mission/:id',element:<p>Đã giao</p>}])
      createRoot(document.getElementById('root')).render(<QueryClientProvider client={cache}>
        <div className="rg-v2"><main className="rg-v2-office" style={{margin:'62px 0 0 226px'}}><RouterProvider router={router}/></main></div>
      </QueryClientProvider>)
    `
  }}],
})
let browser
try {
  await server.listen()
  const origin = new URL(server.resolvedUrls.local[0]).origin
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => console.error(error.message))
  await page.route('**/*', r => {
    const url = new URL(r.request().url())
    return url.origin === origin && !url.pathname.startsWith('/api/') ? r.continue() : r.abort()
  })
  await page.goto(origin)
  const cards = page.getByRole('checkbox')
  await cards.first().waitFor()
  assert.equal(await cards.count(), 5)
  await cards.first().check()
  const scope = page.getByRole('combobox')
  await scope.nth(2).selectOption({index:1})
  await page.locator('input[type=datetime-local]').fill('2030-12-15T10:30')
  page.once('dialog', d => d.dismiss())
  await scope.first().selectOption({index:2})
  assert.equal(await scope.first().evaluate(el => el.selectedIndex), 1)
  const submit = page.getByRole('button', { name:'Giao chuyến bay', exact:true })
  const map = page.locator('.pm-flight-mapping canvas').first()
  await map.waitFor()
  for (const control of [map, submit]) {
    const box = await control.boundingBox()
    assert.ok(box && box.y + box.height <= 720 && box.width > 100, JSON.stringify(box))
  }
  assert.doesNotMatch(await page.locator('body').innerText(), /10000000-0000-4000-8000-/)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 1280))
  if (process.env.FLIGHT_SCREENSHOT) await page.screenshot({path:process.env.FLIGHT_SCREENSHOT})
  await submit.click()
  await page.waitForFunction(() => !!window.disconnect)
  for (const field of [...await scope.all(), ...await cards.all()]) assert.ok(await field.isDisabled())
  await page.evaluate(() => window.disconnect())
  await page.getByRole('button',{name:'Gửi lại yêu cầu'}).click()
  await page.getByText('Đã giao', {exact:true}).waitFor()
  const offers = await page.evaluate(() => window.offers)
  assert.equal(offers.length,2)
  assert.deepEqual(offers[0],offers[1])
  assert.ok(offers[0].key)
  assert.equal(new Set(offers[0].offer.legs.map(l => l.legId)).size,4)
  console.log('W32 fixture passed at 1280×720')
} finally {
  await browser?.close()
  await server.close()
}
