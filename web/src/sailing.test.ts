import { expect, it } from 'vitest'
import {
  at,
  boats,
  courses,
  courseSummary,
  compareSpeeds,
  crosses,
  sailingPath,
  legSail,
  pointOfSail,
  distance,
  daylightEvents,
  grid,
  harbors,
  hour,
  hullSpeed,
  legSpeeds,
  reachSpeed,
  inBay,
  midpoint,
  nearestLeg,
  route,
  sail,
  type Plan,
  type Point,
  type Weather,
} from './sailing'

const a: Point = [-122.44, 37.81]
const b: Point = [-122.44, 37.83]
const plan: Plan = {
  model: 'Catalina 30',
  length: 30,
  points: [b],
  depart: 0,
  harbor: 0,
  round: false,
}
it('intersects two 45 degree tacks upwind and offers both starting sides', () => {
  const { turn, paths } = courses(a, b, 0)
  expect(turn).toBe('Tack')
  for (const [, p] of paths)
    expect(distance(a, p) + distance(p, b)).toBeCloseTo(
      distance(a, b) * Math.SQRT2,
    )
  expect(paths[0][1][0]).toBeGreaterThan(paths[1][1][0])
})
it('suggests a gybe downwind and a direct beam reach', () => {
  expect(courses(a, b, 180).turn).toBe('Gybe')
  expect(courses(a, b, 90).paths).toEqual([[a, b]])
  expect(courses(a, b, 355).turn).toBe('Tack')
})
it('uses waterline, not nominal length', () => {
  expect(hullSpeed(plan)).toBeCloseTo(6.7)
  expect(boats).toHaveLength(12)
})
it('places each departure in the marine zones', () => {
  for (const h of harbors) expect(inBay(h.position)).toBe(true)
  expect(inBay([-122.42, 37.775])).toBe(false)
})
it('returns through all intermediate points', () => {
  const start = harbors[0].position
  expect(route({ ...plan, points: [a, b], round: true })).toEqual([
    start,
    a,
    b,
    a,
    start,
  ])
})
it('uses forecast validity windows and preserves calm', () => {
  expect(at([{ time: 0, wind: 0 }], 0)?.wind).toBe(0)
  expect(at([{ time: 0 }], hour)).toBeUndefined()
  expect(sail(plan, {}, {}).arrival).toBeNull()
})
it('includes gusts later in a leg and requires full hourly coverage', () => {
  const key = grid(midpoint(harbors[0].position, b))
  const forecast = [
    { time: 0, wind: 2, direction: 90, gust: 6 },
    { time: hour, wind: 2, direction: 90, gust: 19 },
    { time: 2 * hour, wind: 2, direction: 90, gust: 30 },
  ] as Weather[]
  expect(sail(plan, { [key]: forecast }, {}).peakGust).toBe(19)
  expect(sail(plan, { [key]: forecast.slice(0, 1) }, {}).peakGust).toBeNull()
})
it('uses later wind when delaying departure', () => {
  const key = grid(midpoint(harbors[0].position, b))
  const weather = {
    [key]: [
      { time: 0, wind: 5, direction: 90 },
      { time: hour, wind: 15, direction: 90 },
    ] as Weather[],
  }
  const trip = sail(plan, weather, {})
  const delayed = sail({ ...plan, depart: hour }, weather, {})
  expect(delayed.arrival! - hour).toBeLessThan(trip.arrival!)
  expect(trip.legs[0].start).toBe(15 * 60000)
})

it('cycles retraced legs even without projected tracks', () => {
  const c: Point = [-122.4, 37.83]
  const stops = [a, b, c, b, a]
  const tap = midpoint(b, c)
  expect(nearestLeg(tap, stops, [], 0)).toBe(1)
  expect(nearestLeg(tap, stops, [], 1)).toBe(2)
  expect(nearestLeg(tap, stops, [], 2)).toBe(1)
})

it('keeps long boards near the route and counts every turn', () => {
  const from = harbors[0].position
  const to: Point = [from[0], 37.85]
  const forecast = [0, hour].map((time) => ({
    time,
    wind: 14,
    direction: 0,
    gust: 19,
  })) as Weather[]
  const trip = sail(
    { ...plan, points: [to] },
    { [grid(midpoint(from, to))]: forecast },
    {},
  )
  expect(trip.legs.length).toBeGreaterThan(2)
  expect(legSail(trip.legs)).toBe('Upwind')
  expect(
    trip.legs.every(
      (l) => pointOfSail(l.heading, l.wind.direction) === 'Close-hauled',
    ),
  ).toBe(true)
  for (const [i, l] of trip.legs.entries()) {
    expect(distance(l.to, [from[0], l.to[1]])).toBeLessThanOrEqual(0.451)
    if (i > 0) expect(l.start - trip.legs[i - 1].end).toBeCloseTo(60000)
  }
})
it('clears Angel Island, Alcatraz and the Alameda approach at multiple wind angles', () => {
  const pairs: [Point, Point][] = [
    [
      [-122.433, 37.84],
      [-122.433, 37.886],
    ],
    [
      [-122.44, 37.827],
      [-122.41, 37.827],
    ],
    [harbors[0].position, harbors[3].position],
  ]
  for (const [from, to] of pairs) {
    expect(crosses(from, to)).toBe(true)
    for (const wind of [0, 90, 180, 270]) {
      const path = sailingPath(from, to, wind)!
      expect(path[0]).toEqual(from)
      expect(path.at(-1)).toEqual(to)
      path.slice(1).forEach((pt, i) => expect(crosses(path[i], pt)).toBe(false))
    }
  }
  expect(sailingPath(a, [-122.42, 37.775], 0)).toBeUndefined()
})

it('finds a long water passage from Alameda into San Pablo Bay', () => {
  const from = harbors[3].position
  const to: Point = [-122.4, 38.08]
  const path = sailingPath(from, to, 315)!
  expect(path.at(-1)).toEqual(to)
  path
    .slice(1)
    .forEach((point, i) => expect(crosses(path[i], point)).toBe(false))
})

it('keeps local currents without counting straight joins as turns', () => {
  const from = harbors[3].position
  const to = harbors[1].position
  const forecast = Array.from({ length: 6 }, (_, i) => ({
    time: i * hour,
    wind: 14,
    direction: 105,
    gust: 18,
  })) as Weather[]
  const trip = sail(
    { ...plan, harbor: 3, points: [to] },
    { [grid(midpoint(from, to))]: forecast },
    {
      SFB1210: forecast.map(({ time }) => ({
        time,
        speed: 1,
        direction: 270,
        depth: 10,
      })),
    },
  )
  expect(
    trip.legs.some(
      (leg, i) =>
        leg.current &&
        i > 0 &&
        !trip.legs[i - 1].current &&
        !trip.legs[i - 1].turn,
    ),
  ).toBe(true)
  trip.legs.slice(1).forEach((leg, i) => {
    const change = ((leg.heading - trip.legs[i].heading + 540) % 360) - 180
    expect(Boolean(trip.legs[i].turn)).toBe(Math.abs(change) > 1e-7)
    if (!trip.legs[i].turn) expect(leg.start).toBe(trip.legs[i].end)
  })
})

it('classifies each bearing relative to wind from the north across 360°', () => {
  expect(
    [350, 315, 60, 270, 130, 180].map((heading) => pointOfSail(heading, 0)),
  ).toEqual([
    'Upwind',
    'Close-hauled',
    'Close reach',
    'Beam reach',
    'Broad reach',
    'Downwind',
  ])
  expect(pointOfSail(5, 355)).toBe('Upwind')
  expect(pointOfSail(90, null)).toBeUndefined()
})

it('shows the next solar event through midnight and after sunset', () => {
  const midnight = Date.parse('2026-12-25T00:00:00-08:00')
  const sunrise = midnight + 7 * hour
  const sunset = midnight + 17 * hour
  const nextRise = sunrise + 24 * hour
  const events = daylightEvents([
    { sunrise, sunset },
    { sunrise, sunset },
    { sunrise: nextRise, sunset: null },
  ] as Weather[])
  const next = (now: number) => events.find((event) => event.time > now)
  expect(events).toHaveLength(3)
  expect(next(midnight)).toEqual({ label: 'Sunrise', time: sunrise })
  expect(next(midnight + 12 * hour)).toEqual({ label: 'Sunset', time: sunset })
  expect(next(sunset)).toEqual({ label: 'Sunrise', time: nextRise })
})

it('continues below half a knot and uses strengthening wind after the hour', () => {
  const key = grid(midpoint(harbors[0].position, b))
  const forecast = [
    { time: 0, wind: 0.8, direction: 90, gust: 2 },
    { time: hour, wind: 10, direction: 90, gust: 15 },
  ] as Weather[]
  const trip = sail(plan, { [key]: forecast }, {})
  expect(trip.arrival).toBeCloseTo(
    hour + ((trip.nm - 0.75 * 0.8 * 0.52) / 5.2) * hour,
  )
  expect(trip.legs[0].waterMiles).toBeCloseTo(trip.nm)
})

it('updates opposing current every half hour and distinguishes a blocked course from a slow one', () => {
  const key = grid(midpoint(harbors[0].position, b))
  const forecast = [{ time: 0, wind: 4, direction: 90, gust: 8 }] as Weather[]
  const current = { time: 0, speed: 2, direction: 180, depth: 10 }
  const trip = sail(
    plan,
    { [key]: forecast },
    {
      SFB1204: [
        current,
        { ...current, time: hour / 2, speed: 1, direction: 0 },
      ],
    },
  )
  expect(trip.arrival).toBeCloseTo(
    hour / 2 + ((trip.nm - 0.25 * 0.08) / 3.08) * hour,
  )
  expect(trip.legs[0].waterMiles).toBeCloseTo(
    (2.08 * (trip.arrival! - trip.legs[0].start)) / hour,
  )
  const blocked = sail(
    plan,
    { [key]: forecast },
    { SFB1204: [{ ...current, speed: 3 }] },
  )
  expect(blocked.error).toContain('Opposing current')
  expect(blocked.arrival).toBeNull()
  expect(blocked.blocked).toBe(true)
})

it('withholds the arrival range when slower sailing reaches calm wind', () => {
  const key = grid(midpoint(harbors[0].position, b))
  const forecast = [
    { time: 0, wind: 3.2, direction: 90, gust: 5 },
    { time: hour, wind: 0, direction: 90, gust: 0 },
  ] as Weather[]
  const trip = compareSpeeds(plan, { [key]: forecast }, {})
  expect(trip.arrival).toBeLessThan(hour)
  expect(trip.range).toBeNull()
  forecast[1].wind = 8
  const resumed = compareSpeeds(plan, { [key]: forecast }, {})
  const remaining = trip.nm - 0.75 * 3.2 * 0.52 * 0.85
  expect(resumed.range?.latest).toBeCloseTo(
    hour + (remaining / (8 * 0.52 * 0.85)) * hour,
  )
})

it('describes the downwind return to Sausalito separately from its broad reaches', () => {
  const mark: Point = [-122.40292, 37.88934]
  const key = grid(midpoint(mark, harbors[1].position))
  const forecast = [0, hour, 2 * hour, 3 * hour].map((time) => ({
    time,
    wind: 12,
    direction: 47,
    gust: 15,
  })) as Weather[]
  const trip = sail(
    { ...plan, harbor: 1, points: [mark], round: true, directReturn: true },
    { [key]: forecast },
    {},
  )
  const back = trip.legs.filter((leg) => leg.routeIndex === 1)
  expect(legSail(back)).toBe('Downwind')
  expect(courseSummary(back)).toBe('5 gybes · Broad reaches')
})

it('keeps returning points of sail while combining adjacent repeats', () => {
  const key = grid(midpoint(harbors[0].position, b))
  const forecast = [{ time: 0, wind: 12, direction: 90, gust: 15 }] as Weather[]
  const [course] = sail(plan, { [key]: forecast }, {}).legs
  const courses = [220, 220, 135, 220].map((heading) => ({
    ...course,
    heading,
  }))
  expect(courseSummary(courses)).toBe(
    'Broad reach → Close-hauled → Broad reach',
  )
})

it('routes through the Gate to offshore water and excludes Farallon land', () => {
  const mark: Point = [-123.02, 37.69]
  expect(inBay([-123.003, 37.698])).toBe(false)
  for (const wind of [90, 270]) {
    const path = sailingPath(harbors[0].position, mark, wind)!
    expect(path.at(-1)).toEqual(mark)
    path
      .slice(1)
      .forEach((point, i) => expect(crosses(path[i], point)).toBe(false))
  }
})

it('covers coastal water northwest of Point Reyes', () => {
  expect(inBay([-123.075, 38.027])).toBe(true)
})

it('keeps upwind boards inside the western planning boundary', () => {
  const path = sailingPath([-123.149, 37.7], [-123.149, 37.74], 0)!
  expect(path.length).toBeGreaterThan(2)
  expect(path.every(([lng]) => lng >= -123.15)).toBe(true)
})

it('recognizes Tomales water but skips unreachable detours from the Gate', () => {
  const point: Point = [-122.83549, 38.09149]
  expect(inBay(point)).toBe(true)
  expect(sailingPath(harbors[0].position, point, 270)).toBeUndefined()
})

it('distinguishes 15 nm reaches below the hull caps and preserves calm wind', () => {
  const times = ['J/24', 'Beneteau Oceanis 51.1'].map((model) => {
    const hull = hullSpeed({ ...plan, model })
    expect(reachSpeed(hull, 0)).toBe(0)
    expect(reachSpeed(hull, 25)).toBeCloseTo(hull * 0.88)
    return (15 / reachSpeed(hull, 10)) * 60
  })
  expect(times.map(Math.round)).toEqual([183, 147])
})

it.each([
  [0, 1, 6],
  [180, 3, 2],
  [90, 3, 5],
])(
  'projects current toward %i° onto a northbound leg',
  (direction, speed, expected) => {
    const forecast = [0, hour].map((time) => ({
      time,
      wind: 5 / 0.52,
      direction: 90,
      gust: 12,
    })) as Weather[]
    const key = grid(midpoint(harbors[0].position, b))
    const currents = [0, hour / 2].map((time) => ({
      time,
      direction,
      speed,
      depth: 2,
    }))
    const trip = sail(plan, { [key]: forecast }, { SFB1204: currents })
    const result = legSpeeds(trip.legs)
    expect(result.ground).toBeCloseTo(expected)
    expect(result.water).toBeCloseTo(5)
    expect(result.effect).toBeCloseTo(expected - 5)
    expect(result.coverage).toBe('full')
  },
)
