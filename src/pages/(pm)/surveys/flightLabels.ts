const uuid = /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i

export function flightText(value?: string | null) {
  return value && !uuid.test(value) ? value.trim() : ''
}

export function flightRouteLabel(route: { routeId: string }, index?: number) {
  const row = route as { routeCode?: string; routeName?: string; code?: string; name?: string }
  return [flightText(row.routeCode ?? row.code), flightText(row.routeName ?? row.name)].filter(Boolean).join(' · ')
    || (index != null && index >= 0 ? 'Tuyến ' + (index + 1) : 'Tuyến chưa có tên')
}
