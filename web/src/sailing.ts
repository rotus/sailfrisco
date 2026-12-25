import TinyQueue from 'tinyqueue'
import bay from './bay.json'
import pacific from './pacific.json'

// NWS PZZ540, PZZ545 and PZZ571, joined and clipped just beyond the planning area.
// The Tomales Bay inlet lies north of the clipped PZZ540 boundary.
const [tomales, ocean] = pacific
export const waterPolygons = [...bay, ocean, tomales]
export const planningArea = {
  west: -123.15,
  east: -122.2,
  south: 37.45,
  north: 38.1,
}
export function inPlanningArea([lng, lat]: Point) {
  const { west, east, south, north } = planningArea
  return lng >= west && lng <= east && lat >= south && lat <= north
}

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
  sunrise: number | null
  sunset: number | null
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
  { id: 'SFB1201', name: 'Bay Entrance', position: [-122.502, 37.8106] },
  { id: 'SFB1202', name: 'Golden Gate NE', position: [-122.46202, 37.82922] },
  { id: 'SFB1220', name: 'Point Bonita', position: [-122.5184, 37.8011] },
  { id: 'SFB1309', name: 'Point Chauncey E', position: [-122.41878, 37.89082] },
  { id: 'SFB1310', name: 'Point Chauncey N', position: [-122.44607, 37.9153] },
  { id: 'SFB1312', name: 'Point San Pablo', position: [-122.43913, 37.96888] },
  { id: 'SFB1314', name: 'Pinole Point', position: [-122.37715, 38.03083] },
  { id: 'SFB1316', name: 'Davis Point', position: [-122.27668, 38.0619] },
  { id: 'SFB1318', name: 'Carquinez Bridge', position: [-122.22753, 38.06237] },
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
// Anchor the light-air estimate to the Catalina 30 (25 ft waterline).
// Use partial hull-speed scaling below the cap, since sail loading is unknown.
export function reachSpeed(hull: number, wind: number) {
  const response = 0.52 * Math.sqrt(hull / 6.7)
  return Math.min(hull * 0.88, wind * response)
}
export function at<T extends { time: number }>(
  series: T[],
  time: number,
  step = hour,
) {
  return series.find((p) => p.time <= time && time - p.time < step)
}
export function daylightEvents(forecast: Weather[]) {
  const events = new Map<number, 'Sunrise' | 'Sunset'>()
  for (const { sunrise, sunset } of forecast) {
    if (sunrise) events.set(sunrise, 'Sunrise')
    if (sunset) events.set(sunset, 'Sunset')
  }
  return [...events]
    .sort(([a], [b]) => a - b)
    .map(([time, label]) => ({ time, label }))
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
const shores = waterPolygons.map((polygon) => {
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
function waterRegion([x, y]: Point) {
  if (!inPlanningArea([x, y])) return
  const index = shores.findIndex((rows) => {
    let inside = false
    for (const [a, b, c, d] of rows.get(band(y)) ?? []) {
      if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a)
        inside = !inside
    }
    return inside
  })
  if (index >= 0) return waterPolygons[index] === tomales ? 'tomales' : 'bay'
}
export function inBay(point: Point) {
  return waterRegion(point) !== undefined
}
// Test the intervals between shoreline intersections. A zone boundary can
// separate two water polygons, and a small island can fall between samples.
export function crosses(a: Point, b: Point) {
  if (!inBay(a) || !inBay(b)) return true
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  const cuts = [0, 1]
  for (const rows of shores) {
    for (
      let row = band(Math.min(a[1], b[1]));
      row <= band(Math.max(a[1], b[1]));
      row++
    ) {
      for (const [x, y, u, v] of rows.get(row) ?? []) {
        const det = dx * (v - y) - dy * (u - x)
        if (!det) continue
        const t = ((x - a[0]) * (v - y) - (y - a[1]) * (u - x)) / det
        const offset = ((x - a[0]) * dy - (y - a[1]) * dx) / det
        if (t > 0 && t < 1 && offset >= 0 && offset <= 1) cuts.push(t)
      }
    }
  }
  if (cuts.length === 2) return false
  cuts.sort((x, y) => x - y)
  for (let i = 1; i < cuts.length; i++) {
    if (cuts[i] - cuts[i - 1] < 1e-10) continue
    const t = (cuts[i] + cuts[i - 1]) / 2
    if (!inBay([a[0] + dx * t, a[1] + dy * t])) return true
  }
  return false
}

type Turn = 'Tack' | 'Gybe' | 'Turn'
export function courses(a: Point, b: Point, wind: number) {
  const heading = bearing(a, b)
  const offset = ((heading - wind + 540) % 360) - 180
  // Grid diagonals can round just below the 45° limit.
  const turn: Turn | null =
    Math.abs(offset) < 45 - 1e-8
      ? 'Tack'
      : Math.abs(offset) > 155
        ? 'Gybe'
        : null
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
// Alternating sides puts consecutive half-boards on the same heading.
// Each cycle spans at most 0.9 nm, limiting lateral excursion to 0.45 nm.
function boards(a: Point, b: Point, wind: number) {
  const { turn, paths } = courses(a, b, wind)
  if (!turn) return crosses(a, b) ? undefined : [a, b]
  const count = Math.max(1, Math.ceil(distance(a, b) / 0.9))
  for (const n of [count, count * 2, count * 4]) {
    for (const side of [0, 1]) {
      const path = [a]
      for (let i = 0; i < n; i++) {
        const bend = paths[(side + i) % 2][1]
        path.push([
          a[0] + (i * (b[0] - a[0]) + bend[0] - a[0]) / n,
          a[1] + (i * (b[1] - a[1]) + bend[1] - a[1]) / n,
        ])
      }
      path.push(b)
      if (path.slice(1).every((end, i) => !crosses(path[i], end))) return path
    }
  }
}

// A* through nearby water cells. The grid is only a guide: smooth it
// into the longest wind-compatible runs that still clear the shoreline.
type Cell = {
  point: Point
  x: number
  y: number
  cost: number
  score: number
  parent?: Cell
}
function detour(a: Point, b: Point, wind: number) {
  const step = 0.1
  const queue = new TinyQueue<Cell>([], (a, b) => a.score - b.score)
  queue.push({ point: a, x: 0, y: 0, cost: 0, score: 0 })
  const costs = new Map([[0, 0]])
  // The shoreline bounds the grid. Exhaust reachable water before giving up.
  while (queue.length) {
    const cell = queue.pop()!
    if (cell.cost > costs.get(cell.x * 1000 + cell.y)!) continue
    if (distance(cell.point, b) < step * 1.6 && !crosses(cell.point, b)) {
      const guide = [b]
      for (let node: Cell | undefined = cell; node; node = node.parent)
        guide.push(node.point)
      const path = [a]
      let index = guide.length - 1
      while (index > 0) {
        let target = 0
        let run: Point[] | undefined
        for (; target < index; target++) {
          if (crosses(guide[index], guide[target])) continue
          run = boards(guide[index], guide[target], wind)
          if (run) break
        }
        if (!run) return
        path.push(...run.slice(1))
        index = target
      }
      return path
    }
    for (let x = cell.x - 1; x <= cell.x + 1; x++) {
      for (let y = cell.y - 1; y <= cell.y + 1; y++) {
        const key = x * 1000 + y
        const cost = cell.cost + step * Math.hypot(x - cell.x, y - cell.y)
        if (cost >= (costs.get(key) ?? Infinity) - 1e-8) continue
        const point: Point = [a[0] + (x * step) / east, a[1] + (y * step) / 60]
        if (crosses(cell.point, point)) continue
        costs.set(key, cost)
        queue.push({
          point,
          x,
          y,
          cost,
          score: cost + distance(point, b),
          parent: cell,
        })
      }
    }
  }
}

// Forecast requests resolve independently. Reuse geometry when only timing,
// current, or boat speed changes during a re-render.
const pathsByWind = new Map<string, Point[] | undefined>()
export function sailingPath(a: Point, b: Point, wind: number) {
  const region = waterRegion(a)
  if (!region || region !== waterRegion(b)) return
  const key = [...a, ...b, wind].join(',')
  if (pathsByWind.has(key)) return pathsByWind.get(key)
  const path = boards(a, b, wind) ?? detour(a, b, wind)
  if (pathsByWind.size >= 96)
    pathsByWind.delete(pathsByWind.keys().next().value!)
  pathsByWind.set(key, path)
  return path
}

function maneuver(
  from: Point,
  via: Point,
  to: Point,
  wind: number,
): Turn | null {
  const before = ((bearing(from, via) - wind + 540) % 360) - 180
  const after = ((bearing(via, to) - wind + 540) % 360) - 180
  // Keep both midpoint current samples when a guide cell lies on a straight run.
  if (Math.abs(((after - before + 540) % 360) - 180) < 1e-7) return null
  if (before * after >= 0) return 'Turn'
  return Math.abs(before - after) <= 180 ? 'Tack' : 'Gybe'
}

export type Leg = {
  routeIndex: number
  from: Point
  to: Point
  start: number
  end: number
  heading: number
  nm: number
  waterMiles: number
  currentCoverage: 'full' | 'partial' | 'none'
  turn: Turn | null
  wind: Wind
  current?: Current
  site: string
}
// Use moving time so turn penalties and harbor allowances only affect the ETA.
export function legSpeeds(courses: Leg[]) {
  let sailing = 0
  let groundMiles = 0
  let waterMiles = 0
  for (const course of courses) {
    sailing += (course.end - course.start) / hour
    groundMiles += course.nm
    waterMiles += course.waterMiles
  }
  return {
    ground: groundMiles / sailing,
    water: waterMiles / sailing,
    effect: (groundMiles - waterMiles) / sailing,
    coverage: courses.every((c) => c.currentCoverage === 'full')
      ? 'full'
      : courses.every((c) => c.currentCoverage === 'none')
        ? 'none'
        : 'partial',
  }
}
export function firstManeuver(courses: Leg[]) {
  const index = courses.findIndex((course) => course.turn)
  if (index < 0) return
  return { course: courses[index], following: courses[index + 1] }
}

export function pointOfSail(heading: number, windFrom: number | null) {
  if (windFrom == null) return
  const angle = Math.abs(((heading - windFrom + 540) % 360) - 180)
  if (angle < 45 - 1e-8) return 'Upwind'
  if (angle < 55) return 'Close-hauled'
  if (angle < 80) return 'Close reach'
  if (angle <= 100) return 'Beam reach'
  if (angle <= 155) return 'Broad reach'
  return 'Downwind'
}

// A waypoint bearing can be downwind even when both boards are broad reaches.
export function legSail(courses: Leg[]) {
  const first = courses[0]
  const last = courses.at(-1)
  if (!first || !last) return
  return pointOfSail(bearing(first.from, last.to), first.wind.direction)
}

export function courseSummary(courses: Leg[]) {
  const counts = new Map<Turn, number>()
  const angles: string[] = []
  for (const { heading, wind, turn } of courses) {
    if (turn) counts.set(turn, (counts.get(turn) ?? 0) + 1)
    const angle = pointOfSail(heading, wind.direction)
    if (angle && angle !== angles.at(-1)) angles.push(angle)
  }
  const parts = [...counts].map(
    ([turn, count]) =>
      count + ' ' + turn.toLowerCase() + (count === 1 ? '' : 's'),
  )
  if (angles.length > 1 || angles[0] !== legSail(courses)) {
    const coursesLabel = angles.join(' → ')
    if (coursesLabel)
      parts.push(
        coursesLabel === 'Broad reach' && counts.has('Gybe')
          ? 'Broad reaches'
          : coursesLabel,
      )
  }
  return parts.join(' · ')
}

export function duration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60000))
  if (minutes < 60) return minutes + ' min'
  return Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
}

export function legEndpoints(plan: Plan, i: number) {
  const stops = route(plan)
  function name(index: number) {
    if (index === 0) return harbors[plan.harbor].name
    const number =
      index <= plan.points.length ? index : stops.length - 1 - index
    return stopName(stops[index]) ?? 'Waypoint ' + number
  }
  return name(i) + ' → ' + name(i + 1)
}

// Hold the planned point of sail for each board, sampling wind strength
// hourly and the local along-course current at each half-hour boundary.
function boardTime(
  start: number,
  nm: number,
  heading: number,
  windFrom: number,
  hull: number,
  forecast: Weather[],
  currents: Current[],
  deadline: number,
  speedFactor: number,
) {
  const angle = Math.abs(((heading - windFrom + 540) % 360) - 180)
  const efficiency = angle < 60 ? 0.75 : angle > 135 ? 0.83 : 1
  let end = start
  let remaining = nm
  let waterMiles = 0
  let sampled = false
  let missing = false
  while (remaining > 0) {
    if (end >= deadline)
      return { error: 'Passage exceeds the 24-hour planning window.' }
    const wind = at(forecast, end)?.wind
    if (wind == null)
      return { error: 'Wind forecast unavailable for this leg or date.' }
    const current = at(currents, end, hour / 2)
    if (current?.direction == null) missing = true
    else sampled = true
    const projected =
      current?.direction == null
        ? 0
        : Math.abs(current.speed) *
          Math.cos((heading - current.direction) * rad)
    const throughWater = reachSpeed(hull, wind) * efficiency * speedFactor
    const overGround = throughWater + projected
    if (throughWater <= 0 || overGround <= 0) {
      const reason =
        throughWater <= 0
          ? 'Calm wind'
          : 'Opposing current (' +
            Math.abs(projected).toFixed(1) +
            ' kt) cancels boat speed (' +
            throughWater.toFixed(1) +
            ' kt)'
      return { error: reason + ' at ' + clock(end) + '.', blocked: true }
    }
    const boundary = Math.min(
      deadline,
      (Math.floor(end / (hour / 2)) + 1) * (hour / 2),
    )
    const available = (boundary - end) / hour
    const needed = remaining / overGround
    waterMiles += throughWater * Math.min(needed, available)
    if (needed <= available) {
      end += needed * hour
      break
    }
    remaining -= available * overGround
    end = boundary
  }
  const currentCoverage: Leg['currentCoverage'] = !sampled
    ? 'none'
    : missing
      ? 'partial'
      : 'full'
  return { end, waterMiles, currentCoverage }
}

export function sail(
  plan: Plan,
  weather: Record<string, Weather[]>,
  currents: Record<string, Current[]>,
  speedFactor = 1,
) {
  const points = route(plan)
  const legs: Leg[] = []
  let time = plan.depart + harbors[plan.harbor].exit * 60000
  let peakGust: number | null = 0
  let error = ''
  let landCrossing = false
  let blocked = false
  const hull = hullSpeed(plan)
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
    const path = sailingPath(a, b, wind.direction)
    if (!path) {
      landCrossing = true
      failedLeg = i - 1
      error =
        'No clear sailing path found. Move the waypoint or add a mark offshore.'
      break
    }
    const firstCourse = legs.length
    for (let j = 1; j < path.length; j++) {
      const from = path[j - 1],
        to = path[j]
      const center = midpoint(from, to)
      const site = nearestSite(center)
      const localCurrents =
        distance(site.position, center) <= 2 ? (currents[site.id] ?? []) : []
      const current = at(localCurrents, time, hour / 2)
      const heading = bearing(from, to)
      const nm = distance(from, to)
      const result = boardTime(
        time,
        nm,
        heading,
        wind.direction,
        hull,
        forecast,
        localCurrents,
        plan.depart + 24 * hour,
        speedFactor,
      )
      if (result.error != null) {
        failedLeg = i - 1
        legs.splice(firstCourse)
        blocked = result.blocked ?? false
        error = result.error
        break
      }
      const { end, waterMiles } = result
      for (
        let t = Math.floor(time / hour) * hour;
        t < end && peakGust != null;
        t += hour
      ) {
        const gust = at(forecast, t)?.gust
        peakGust = gust == null ? null : Math.max(peakGust, gust)
      }
      const turn =
        j + 1 < path.length
          ? maneuver(from, to, path[j + 1], wind.direction)
          : null
      legs.push({
        routeIndex: i - 1,
        from,
        to,
        start: time,
        end,
        heading,
        nm,
        waterMiles,
        currentCoverage: result.currentCoverage,
        turn,
        wind: { ...wind, wind: at(forecast, time)?.wind ?? wind.wind },
        current,
        site: site.name,
      })
      time = end + (turn ? 60000 : 0)
    }
    if (error) break
  }
  if (plan.round && legs.length) time += harbors[plan.harbor].exit * 60000
  if (!error && legs.length && time - plan.depart > 24 * hour)
    error = 'Passage exceeds the 24-hour planning window.'
  return {
    legs,
    failedLeg,
    blocked,
    landCrossing,
    peakGust: legs.length ? peakGust : null,
    error,
    arrival: !error && legs.length ? time : null,
    nm: legs.reduce((sum, l) => sum + l.nm, 0),
  }
}
export function compareSpeeds(
  plan: Plan,
  weather: Record<string, Weather[]>,
  currents: Record<string, Current[]>,
) {
  const trip = sail(plan, weather, currents)
  if (trip.arrival == null) return { ...trip, range: null }
  const faster = sail(plan, weather, currents, 1.15).arrival
  const slower = sail(plan, weather, currents, 0.85).arrival
  // A different current or sailing path can change the order of arrivals.
  const range =
    faster == null || slower == null
      ? null
      : {
          earliest: Math.min(faster, trip.arrival, slower),
          latest: Math.max(faster, trip.arrival, slower),
        }
  return { ...trip, range }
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
