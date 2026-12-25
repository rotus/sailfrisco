import { useEffect, useState } from 'react'
import {
  at,
  grid,
  harbors,
  hour,
  midpoint,
  route,
  sites,
  type Plan,
  type Weather,
  type Tide,
  type Wind,
  type Current,
} from './sailing'

type Feed<T> = { data: T; updated: number; stale?: boolean }
export type Notice = GeoJSON.Feature<
  GeoJSON.Geometry,
  { title: string; description: string; begin: number; end: number }
>
type Alert = {
  id: string
  event: string
  areaDesc: string
  headline: string
  description: string
  expires: string
}
export function useFeeds(plan: Plan, planning: boolean) {
  const [cache, setCache] = useState<Record<string, Feed<unknown>>>({})
  const [now, setNow] = useState(Date.now)
  const harbor = harbors[plan.harbor]
  const points = route(plan)
  const grids = [
    ...new Set([
      grid(harbor.position),
      ...(planning
        ? points.slice(1).map((p, i) => grid(midpoint(points[i], p)))
        : []),
    ]),
  ]
  const hasLevels = ['9414290', '9414750', '9414816'].includes(harbor.station)
  const bayZones = ['PZZ530', 'PZZ531']
  const zones = [...bayZones]
  // Detours can enter coastal waters even when the waypoints stay in the Bay.
  if (planning) zones.push('PZZ540', 'PZZ545', 'PZZ571')
  const paths = [
    ...(hasLevels ? ['levels/' + harbor.station] : []),
    ...(planning ? ['notices/bay'] : []),
    ...grids.map((g) => 'weather/' + g),
    'wind/9414290',
    'tides/' + harbor.station,
    ...sites.map((s) => 'current/' + s.id),
    ...zones.map((zone) => 'alerts/' + zone),
  ]
  const key = paths.join('|')
  const refresh = Math.floor(now / 300000)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    for (const path of key.split('|')) {
      fetch('/api/' + path, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw Error('Unavailable')
          const feed = await response.json()
          if (!controller.signal.aborted)
            setCache((old) => ({ ...old, [path]: feed }))
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setCache((old) => ({
              ...old,
              [path]: { ...old[path], stale: true },
            }))
        })
    }
    return () => controller.abort()
  }, [key, refresh])
  function data<T>(path: string) {
    const feed = cache[path]
    if (!feed?.stale) return feed?.data as T | undefined
  }
  const weather: Record<string, Weather[]> = {}
  for (const g of grids) weather[g] = data<Weather[]>('weather/' + g) ?? []
  const currents: Record<string, Current[]> = {}
  for (const site of sites)
    currents[site.id] = data<Current[]>('current/' + site.id) ?? []
  const alerts = zones.flatMap((zone) =>
    (data<{ alerts: Alert[] }>('alerts/' + zone)?.alerts ?? []).map(
      (alert) => ({ ...alert, bay: bayZones.includes(zone) }),
    ),
  )
  const forecast = weather[grids[0]]
  const observed = data<Wind>('wind/9414290')
  const notices = data<{ partial: boolean; features: Notice[] }>('notices/bay')
  const features =
    notices?.features?.filter(
      (n) =>
        (!n.properties.begin ||
          n.properties.begin <= plan.depart + 24 * hour) &&
        (!n.properties.end || n.properties.end >= plan.depart),
    ) ?? []
  return {
    notices: features,
    partial: notices?.partial,
    levels:
      data<{ time: number; height: number }[]>('levels/' + harbor.station) ??
      [],
    now,
    weather,
    currents,
    forecast,
    conditions: at(forecast, now),
    updated: cache['weather/' + grids[0]]?.updated,
    observed: observed && now - observed.time < hour ? observed : undefined,
    tides: data<Tide[]>('tides/' + harbor.station) ?? [],
    bayAlertsReady: bayZones.every((zone) => data('alerts/' + zone) != null),
    alerts: alerts.filter(
      (a, i) =>
        Date.parse(a.expires) > now &&
        alerts.findIndex((b) => b.id === a.id) === i,
    ),
    missing: paths.filter((path) => cache[path]?.stale),
    loading: paths.some((path) => !cache[path]),
  }
}
export type Feeds = ReturnType<typeof useFeeds>
