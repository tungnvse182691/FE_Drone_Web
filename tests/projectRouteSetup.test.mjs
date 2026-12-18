import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const serviceSource = readFileSync(
  new URL('../src/api/services/projectRouteSetupService.ts', import.meta.url),
  'utf8',
)

test('projectRouteSetupService wires RouteSources, RouteCreate, RouteReplace, and W39 with required headers', () => {
  assert.match(serviceSource, /\/route-candidates/, 'RouteSources endpoint must be present')
  assert.match(serviceSource, /apiClient\.post<[\s\S]*?>\(\s*`\$\{projectBase\(projectId\)\}\/routes`/, 'RouteCreate must POST /projects/{projectId}/routes')
  assert.match(serviceSource, /apiClient\.put<[\s\S]*?>\(\s*`\$\{projectBase\(projectId\)\}\/routes\/\$\{encodeURIComponent\(routeId\)\}`/, 'RouteReplace must PUT /projects/{projectId}/routes/{routeId}')
  assert.match(serviceSource, /'Idempotency-Key': idempotencyKey/, 'RouteCreate and RouteReplace must send Idempotency-Key')
  assert.match(serviceSource, /'If-Match': ifMatch/, 'RouteReplace must send If-Match from W39 ETag')
  assert.match(serviceSource, /route_setup_schema_unavailable/, 'Must handle 503 route_setup_schema_unavailable')
  assert.match(serviceSource, /nextCursor/, 'RouteSources must follow nextCursor pagination')
  assert.match(serviceSource, /await this\.readRoute\(projectId,/, 'Must read back W39 after create/replace')
})
