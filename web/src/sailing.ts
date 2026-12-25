import bay from './bay.json'

export type Point = [number, number]
export type Wind = {
  time: number
  wind: number | null
  gust: number | null
  direction: number | null
}
export type Weather = Wind & {
  temp: number | null
  humidity: number | null
  pressure: number | null
  visibility: number | null
  code: number | null
  sunset: number
}
export type Current = {
  time: number
  speed: number
  depth: number
  direction: number | null
}
export type Tide = { time: number; height: number; high: boolean }
export const hour = 3600000
export const harbors: {
  name: string
  position: Point
  image: string
  station: string
  exit: number
}[] = [
  {
    name: 'San Francisco',
    image: 'sf',
    position: [-122.44, 37.8105],
    station: '9414290',
    exit: 15,
  },
  {
    name: 'Sausalito',
    image: 'sausalito',
    position: [-122.475, 37.855],
    station: '9414806',
    exit: 15,
  },
  {
    name: 'Berkeley',
    image: 'berkeley',
    position: [-122.32, 37.862],
    station: '9414816',
    exit: 20,
  },
  {
    name: 'Alameda',
    image: 'alameda',
    position: [-122.319, 37.796],
    station: '9414750',
    exit: 30,
  },
  {
    name: 'Richmond',
    image: 'richmond',
    position: [-122.363, 37.902],
    station: '9414849',
    exit: 20,
  },
]
// Approximate approaches in open water, not berth coordinates.
export const harborStops: {
  name: string
  position: Point
  amenities: string
  url: string
}[] = [
  {
    name: 'Tiburon',
    position: [-122.457, 37.871],
    amenities: 'Food & drinks',
    url: 'https://samscafe.com/',
  },
  {
    name: 'Emeryville',
    position: [-122.319, 37.84],
    amenities: 'Gas & diesel',
    url: 'https://safeharbor.com/locations/safe-harbor-emeryville/',
  },
  {
    name: 'Ayala Cove',
    position: [-122.436, 37.868],
    amenities: 'Picnic & moorings',
    url: 'https://angelisland.org/visitor-information/boating-camping/',
  },
]
export const destinations = [...harbors, ...harborStops]
export function isHomecoming(plan: Plan) {
  const last = plan.points.at(-1)
  return (
    !!last &&
    (plan.round || distance(last, harbors[plan.harbor].position) < 0.01)
  )
}
export function stopName(point: Point) {
  return destinations.find((h) => distance(h.position, point) < 0.01)?.name
}
export const sites: { id: string; name: string; position: Point }[] = [
  { id: 'SFB1204', name: 'SW Alcatraz', position: [-122.432, 37.81425] },
  { id: 'SFB1203', name: 'Golden Gate', position: [-122.473, 37.82007] },
  {
    id: 'SFB1210',
    name: 'Treasure Island NW',
    position: [-122.38717, 37.83733],
  },
  { id: 'SFB1212', name: 'Raccoon Strait', position: [-122.44197, 37.87192] },
  { id: 'SFB1213', name: 'Oakland Channel', position: [-122.3183, 37.795] },
  { id: 'SFB1218', name: 'Emeryville', position: [-122.32537, 37.84332] },
]
// Waterline in feet from SailboatData model specifications; 22 Sport from Catalina's brochure.
export const boats: [string, number, number][] = [
  ['West Wight Potter 19', 19, 16.75],
  ['Catalina 22 Sport', 22, 19 + 4 / 12],
  ['J/24', 24, 20],
  ['Catalina 25', 25, 22.17],
  ['Catalina 275 Sport', 27, 26.57],
  ['Pearson 28-2', 28, 24.37],
  ['Catalina 30', 30, 25],
  ['Beneteau Oceanis 34.1', 34, 31.17],
  ['Islander 36', 36, 28.25],
  ['Catalina 425', 42, 39.08],
  ['Beneteau Oceanis 46.1', 46, 43.44],
  ['Beneteau Oceanis 51.1', 51, 47.64],
]
export type Plan = {
  harbor: number
  model: string
  length: number
  points: Point[]
  depart: number
  round: boolean
  finished?: boolean
  directReturn?: boolean
}
export function hullSpeed(plan: Plan) {
  const waterline =
    boats.find((b) => b[0] === plan.model)?.[2] ?? plan.length * 0.85
  return 1.34 * Math.sqrt(waterline)
}
export function at<T extends { time: number }>(
  series: T[],
  time: number,
  step = hour,
) {
  return series.find((p) => p.time <= time && time - p.time < step)
}
export const clock = (time: number) =>
  new Date(time).toLocaleTimeString('en-US', {
    timeZone: 'America/Los_Angeles',
    hour: 'numeric',
    minute: '2-digit',
  })
export const compass = (angle: number | null) =>
  angle == null
    ? '—'
    : [
        'N',
        'NNE',
        'NE',
        'ENE',
        'E',
        'ESE',
        'SE',
        'SSE',
        'S',
        'SSW',
        'SW',
        'WSW',
        'W',
        'WNW',
        'NW',
        'NNW',
      ][Math.round(angle / 22.5) % 16]
export const grid = ([x, y]: Point) => y.toFixed(2) + ',' + x.toFixed(2)
const rad = Math.PI / 180
// Local tangent plane in nautical miles, centered on San Francisco Bay.
const east = 60 * Math.cos(37.84 * rad)
export function distance(a: Point, b: Point) {
  return Math.hypot((b[0] - a[0]) * east, (b[1] - a[1]) * 60)
}
function bearing(a: Point, b: Point) {
  return (
    (360 + Math.atan2((b[0] - a[0]) * east, (b[1] - a[1]) * 60) / rad) % 360
  )
}
export function midpoint(a: Point, b: Point): Point {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}
export function route(plan: Plan) {
  const points = [harbors[plan.harbor].position, ...plan.points]
  if (!plan.round || points.length === 1) return points
  if (plan.directReturn) return [...points, points[0]]
  return points.concat(points.slice(0, -1).reverse())
}
// Include both the dashed waypoint course and the projected sailing tracks.
// A second tap on an overlapping track advances to its return leg.
export function nearestLeg(
  point: Point,
  stops: Point[],
  legs: Leg[],
  selected: number,
) {
  function separation(a: Point, b: Point) {
    const dx = (b[0] - a[0]) * east
    const dy = (b[1] - a[1]) * 60
    const dot = (point[0] - a[0]) * east * dx + (point[1] - a[1]) * 60 * dy
    const fraction = Math.max(0, Math.min(1, dot / (dx * dx + dy * dy || 1)))
    return distance(point, [
      a[0] + fraction * (b[0] - a[0]),
      a[1] + fraction * (b[1] - a[1]),
    ])
  }
  const gaps = stops.slice(1).map((to, i) => separation(stops[i], to))
  for (const l of legs) {
    gaps[l.routeIndex] = Math.min(gaps[l.routeIndex], separation(l.from, l.to))
  }
  const best = Math.min(...gaps)
  const matches = gaps.flatMap((gap, i) => (gap <= best + 0.001 ? [i] : []))
  return matches[(matches.indexOf(selected) + 1) % matches.length]
}

export function nearestSite(point: Point) {
  return sites.reduce((a, b) =>
    distance(a.position, point) < distance(b.position, point) ? a : b,
  )
}
// NWS marine-zone outlines are coarse. Use only to flag possible crossings.
// Index edges by latitude so scrubbing a route avoids scanning the entire coastline.
const band = (lat: number) => Math.floor(lat * 100)
const shores = bay.map((polygon) => {
  const rows = new Map<number, number[][]>()
  for (const ring of polygon) {
    for (let i = 1; i < ring.length; i++) {
      const [x, y] = ring[i - 1]
      const [u, v] = ring[i]
      for (let row = band(Math.min(y, v)); row <= band(Math.max(y, v)); row++) {
        if (!rows.has(row)) rows.set(row, [])
        rows.get(row)!.push([x, y, u, v])
      }
    }
  }
  return rows
})
export function inBay([x, y]: Point) {
  return shores.some((rows) => {
    let inside = false
    for (const [a, b, c, d] of rows.get(band(y)) ?? []) {
      if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a)
        inside = !inside
    }
    return inside
  })
}
function crosses(a: Point, b: Point) {
  const count = Math.ceil(distance(a, b) * 15)
  for (let i = 1; i <= count; i++) {
    const f = i / count
    if (!inBay([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]))
      return true
  }
  return false
}

type Turn = 'Tack' | 'Gybe'
export function courses(a: Point, b: Point, wind: number) {
  const heading = bearing(a, b)
  const offset = ((heading - wind + 540) % 360) - 180
  const turn: Turn | null =
    Math.abs(offset) < 45 ? 'Tack' : Math.abs(offset) > 155 ? 'Gybe' : null
  if (!turn) return { turn, paths: [[a, b]] }
  const axis = turn === 'Tack' ? wind : wind + 180
  const angle = turn === 'Tack' ? 45 : 30
  const delta = ((heading - axis + 540) % 360) - 180
  // Intersection of the two laylines, solved using the sine rule.
  const paths = [1, -1].map((sign) => {
    const nm =
      (distance(a, b) * Math.sin((angle + sign * delta) * rad)) /
      Math.sin(2 * angle * rad)
    const path = (axis + sign * angle) * rad
    const bend: Point = [
      a[0] + (nm * Math.sin(path)) / east,
      a[1] + (nm * Math.cos(path)) / 60,
    ]
    return [a, bend, b]
  })
  return { turn, paths }
}
export type Leg = {
  routeIndex: number
  from: Point
  to: Point
  start: number
  end: number
  heading: number
  nm: number
  turn: Turn | null
  wind: Wind
  current?: Current
  site: string
  land: boolean
}
export function sail(
  plan: Plan,
  weather: Record<string, Weather[]>,
  currents: Record<string, Current[]>,
) {
  const points = route(plan)
  const legs: Leg[] = []
  let time = plan.depart + harbors[plan.harbor].exit * 60000
  let sailingTime = 0
  let peakGust: number | null = 0
  let error = ''
  let landCrossing = false
  let failedLeg: number | null = null
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    if (distance(a, b) < 0.01) continue
    const mid = midpoint(a, b)
    const forecast = weather[grid(mid)] ?? []
    const wind = at(forecast, time)
    if (wind?.direction == null || wind.wind == null) {
      failedLeg = i - 1
      error = 'Wind forecast unavailable for this leg or date.'
      break
    }
    const { turn, paths } = courses(a, b, wind.direction)
    const clearPath = paths.find((p) =>
      p.slice(1).every((end, j) => !crosses(p[j], end)),
    )
    if (!clearPath) landCrossing = true
    const path = clearPath ?? paths[0]
    for (let j = 1; j < path.length; j++) {
      const from = path[j - 1],
        to = path[j]
      const site = nearestSite(midpoint(from, to))
      const current =
        distance(site.position, midpoint(from, to)) <= 2
          ? at(currents[site.id] ?? [], time, hour / 2)
          : undefined
      const heading = bearing(from, to)
      const nm = distance(from, to)
      const angle = Math.abs(((heading - wind.direction + 540) % 360) - 180)
      const projected =
        current?.direction == null
          ? 0
          : Math.abs(current.speed) *
            Math.cos((heading - current.direction) * rad)
      const throughWater =
        Math.min(hullSpeed(plan) * 0.88, wind.wind * 0.52) *
        (angle < 60 ? 0.75 : angle > 135 ? 0.83 : 1)
      if (throughWater < 0.5 || throughWater + projected < 0.5) {
        failedLeg = i - 1
        if (j > 1) legs.pop()
        error = 'Too little progress under sail. Try another departure.'
        break
      }
      const end = time + (nm / (throughWater + projected)) * hour
      for (
        let t = Math.floor(time / hour) * hour;
        t < end && peakGust != null;
        t += hour
      ) {
        const gust = at(forecast, t)?.gust
        peakGust = gust == null ? null : Math.max(peakGust, gust)
      }
      sailingTime += end - time
      legs.push({
        routeIndex: i - 1,
        from,
        to,
        start: time,
        end,
        heading,
        nm,
        turn: j === 1 ? turn : null,
        wind,
        current,
        site: site.name,
        land: crosses(from, to),
      })
      time = end + (j === 1 && turn ? 60000 : 0)
    }
    if (error) break
  }
  if (plan.round && legs.length) time += harbors[plan.harbor].exit * 60000
  if (!error && landCrossing) error = 'Route crosses the approximate shoreline.'
  if (!error && legs.length && time - plan.depart > 24 * hour)
    error = 'Passage exceeds the 24-hour planning window.'
  return {
    legs,
    failedLeg,
    landCrossing,
    sailingTime,
    peakGust: legs.length ? peakGust : null,
    error,
    arrival: !error && legs.length ? time : null,
    nm: legs.reduce((sum, l) => sum + l.nm, 0),
  }
}
export const number = (n?: number | null) => (n == null ? '—' : Math.round(n))
export const flow = (p?: Current) =>
  !p
    ? '—'
    : Math.abs(p.speed) < 0.05
      ? 'Near slack'
      : (p.speed > 0 ? 'Flood ' : 'Ebb ') + Math.abs(p.speed).toFixed(1)
export const day = (time: number) =>
  new Date(time).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'America/Los_Angeles',
  })
