// Shared by the browser and the Vercel function. Only individual JSON resources.
const id = '[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}'
const routes = [
  '/(cases|survey-plans|survey-tasks|drones|users|notifications|uploads)/:id',
  '/cases/:id/routing',
  '/retention/holds/:id',
  '/projects/:id/retention/(files|evaluations)/:id',
  '/projects/:id/offline/(devices|packages|grants|snapshots|batches|origins|artifacts)/:id',
  '/projects/:id/(road-coverage|lifecycle)',
  '/projects/:id/(defect-groups|field-repair-points|normal-repair-lots|normal-dispatch-groups|field-policy-sets)/:id',
  '/projects/:id/(defects|field-inspection-tasks|field-observations|receiving-requests|ai-candidates|labels)/:id',
  '/projects/:id/repair-policies/(drafts|revisions)/:id',
  '/projects/:id/repair-packages/:id/items/:id(/eligibility|/safety-measures/:id|/notification-supervisor)?',
  '/projects/:id/repair-packages/:id/items/:id/tasks/:id/late-claims/:id',
  '/projects/:id/road-geometry-drafts/:id',
  '/projects/:id/road-sections/:id/geometry-drafts/:id',
  '/projects/:id/road-sections/:id/versions/:id/segment-sets/:id',
].map(pattern => new RegExp('^' + pattern.replaceAll(':id', id) + '$'))

export function originRead(path, params = {}) {
  if (typeof path !== 'string' || !routes.some(route => route.test(path))) return false
  if (!params || Object.getPrototypeOf(params) !== Object.prototype) return false
  return Object.entries(params).every(([key, value]) => value === undefined ||
    (key === 'revision' && path.includes('/normal-repair-lots/') &&
      ['string', 'number'].includes(typeof value) && /^[1-9]\d{0,9}$/.test(String(value))))
}

export function originTag(tag, version) {
  if (typeof tag !== 'string' || !/^"[\x21\x23-\x7e]+"$/.test(tag)) return null
  if (version != null && (typeof version !== 'string' || (version !== tag && `"${version}"` !== tag))) return null
  return tag
}
