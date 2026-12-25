import { useEffect, useState, useRef, useMemo, lazy, Suspense } from 'react'
import {
  boats,
  day,
  flow,
  number,
  clock,
  compass,
  compareSpeeds,
  distance,
  duration,
  courseSummary,
  harbors,
  isHomecoming,
  firstManeuver,
  legSail,
  pointOfSail,
  legEndpoints,
  nearestLeg,
  harborStops,
  stopName,
  hour,
  hullSpeed,
  reachSpeed,
  route,
  sail,
  type Plan,
  type Point,
} from './sailing'
import { Harbor } from './Conditions'
import LegPanel, { TripTimeline } from './LegPanel'
import './plannerMap.css'
import type { Feeds } from './feeds'
const BayMap = lazy(() => import('./BayMap'))

function eta(time: number | null, depart: number) {
  return time
    ? (day(time) === day(depart) ? '' : day(time) + ' ') + clock(time)
    : '—'
}
function inspectingRoute(plan: Plan) {
  return plan.points.length > 0 && (plan.finished ?? isHomecoming(plan))
}

export function RouteActions({
  plan,
  change,
}: {
  plan: Plan
  change: (update: Partial<Plan>) => void
}) {
  const inspecting = inspectingRoute(plan)
  const [share, setShare] = useState<{ plan: Plan; text: string }>()
  useEffect(() => {
    if (share?.text !== 'Link copied') return
    const timer = setTimeout(() => setShare(undefined), 2500)
    return () => clearTimeout(timer)
  }, [share])
  async function copy() {
    const url = new URL(location.href)
    url.hash = encodeURIComponent(JSON.stringify(plan))
    try {
      await navigator.clipboard.writeText(url.href)
      setShare({ plan, text: 'Link copied' })
    } catch {
      setShare({ plan, text: url.href })
    }
  }
  return (
    <div className="chart-actions">
      <button onClick={copy}>Share route</button>
      {plan.points.length > 0 && (
        <button
          className="mode"
          onClick={() => change({ finished: !inspecting })}
        >
          {inspecting ? 'Edit route' : 'Finish route'}
        </button>
      )}
      {share?.plan === plan && (
        <output>
          {share.text}
          {share.text !== 'Link copied' && (
            <button onClick={() => setShare(undefined)}>Dismiss</button>
          )}
        </output>
      )}
    </div>
  )
}

export default function Planner({
  plan,
  change,
  feeds,
}: {
  plan: Plan
  change: (update: Partial<Plan>) => void
  feeds: Feeds
}) {
  const [selected, setSelected] = useState(0)
  const { weather, currents, loading } = feeds
  const { points, depart } = plan
  const [trip, later] = useMemo(
    () => [
      compareSpeeds(plan, weather, currents),
      compareSpeeds({ ...plan, depart: depart + hour }, weather, currents),
    ],
    [plan, weather, currents, depart],
  )
  const stops = route(plan)
  const count = stops.length - 1
  const active = Math.min(selected, count - 1)
  const cards = useRef<HTMLDivElement>(null)
  const legList = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const list = legList.current
    const row = list?.children[active] as HTMLElement | undefined
    if (!list || !row) return
    const top = row.offsetTop
    const bottom = top + row.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop = bottom - list.clientHeight
  }, [active, count, trip.legs])
  function selectLeg(index: number, fromMap = false) {
    setSelected(index)
    if (fromMap) {
      const card = cards.current?.children[index] as HTMLElement | undefined
      if (card && cards.current)
        cards.current.scrollLeft = card.offsetLeft - cards.current.offsetLeft
      return
    }
    cards.current?.children[index]?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    })
  }
  const segments = trip.legs.filter((l) => l.routeIndex === active)
  const maneuver = firstManeuver(segments)
  const next =
    maneuver?.following ?? trip.legs.find((l) => l.routeIndex === active + 1)
  const harbor = harbors[plan.harbor]
  const home = isHomecoming(plan)
  const inspecting = inspectingRoute(plan)
  function mapClick(point: Point) {
    if (inspecting) selectLeg(nearestLeg(point, stops, trip.legs, active), true)
    else add(point)
  }
  function add(p: Point) {
    if (
      points.length < 12 &&
      distance(points.at(-1) ?? harbor.position, p) > 0.02
    ) {
      setSelected(points.length)
      change({ points: [...points, p], finished: false })
    }
  }
  const times = Array.from(
    { length: 96 },
    (_, i) => Math.ceil(feeds.now / hour) * hour + i * hour,
  )
  const alternative = useMemo(() => {
    if (!trip.blocked || loading) return
    const limit = Math.ceil(feeds.now / hour) * hour + 96 * hour
    for (let offset = 1; offset <= 6; offset++) {
      const candidate = depart + offset * hour
      if (candidate >= limit) break
      const projection =
        offset === 1
          ? later
          : sail({ ...plan, depart: candidate }, weather, currents)
      if (projection.arrival) return candidate
    }
  }, [trip.blocked, loading, feeds.now, depart, later, plan, weather, currents])
  return (
    <>
      <section className="planner" aria-label="Plan a sail">
        <div className="wrap plan-inputs">
          <label>
            Start harbor <Harbor plan={plan} change={change} />
          </label>
          <label>
            Boat{' '}
            <select
              value={plan.model}
              onChange={(e) =>
                change({
                  model: e.target.value,
                  length:
                    boats.find((b) => b[0] === e.target.value)?.[1] ??
                    plan.length,
                })
              }
            >
              <option value="">Custom length</option>
              {boats.map(([name]) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          {!plan.model && (
            <label className="length-field">
              Length{' '}
              <span>
                <input
                  type="range"
                  min="18"
                  max="55"
                  value={plan.length}
                  onChange={(e) => change({ length: +e.target.value })}
                />
                {plan.length} ft
              </span>
            </label>
          )}
          <label className="departure-field">
            Departure{' '}
            <select
              value={depart}
              onChange={(e) => change({ depart: +e.target.value })}
            >
              {times.map((time) => (
                <option key={time} value={time}>
                  {day(time)} · {clock(time)}
                </option>
              ))}
            </select>
          </label>
          <label className="return-check">
            Return to start
            <input
              type="checkbox"
              checked={plan.round}
              onChange={(e) =>
                change({
                  round: e.target.checked,
                  finished: points.length > 0 && e.target.checked,
                })
              }
            />
          </label>
          {plan.round && (
            <label>
              Return route
              <select
                value={plan.directReturn ? 'direct' : 'retrace'}
                onChange={(e) =>
                  change({ directReturn: e.target.value === 'direct' })
                }
              >
                <option value="retrace">Retrace waypoints</option>
                <option value="direct">Direct to start</option>
              </select>
            </label>
          )}
        </div>
        <div className="chart">
          <div className="planning-row">
            {count > 0 ? (
              <LegPanel
                plan={plan}
                trip={trip}
                active={active}
                loading={loading}
                alternative={alternative}
                departAt={(time) => change({ depart: time })}
                select={(i) => selectLeg(i, true)}
              />
            ) : (
              <section className="leg-panel empty">
                <h2>First leg</h2>
                <strong>From {harbor.name}</strong>
                <p>Choose a harbor or tap the map to add a waypoint.</p>
                <p>Tap Start to return home.</p>
              </section>
            )}
            <div className="map-stage">
              <div className="legend">
                <span>– – Direct</span>
                <span>━━ Projected</span>
                <span>━━ Selected leg</span>
              </div>
              <Suspense fallback={<div className="map">Loading map…</div>}>
                <BayMap
                  currents={currents}
                  notices={feeds.notices}
                  plan={plan}
                  legs={trip.legs}
                  selected={active}
                  add={mapClick}
                  move={(index, point) => {
                    const original = points[index]
                    if (
                      inspecting ||
                      (original[0] === point[0] && original[1] === point[1])
                    )
                      return
                    const updated = points.slice()
                    updated[index] = point
                    change({ points: updated, finished: false })
                  }}
                  inspecting={inspecting}
                  returnToStart={() => {
                    if (inspecting) mapClick(harbor.position)
                    else
                      change({
                        round: true,
                        directReturn: true,
                        finished: true,
                      })
                  }}
                />
              </Suspense>
            </div>
            <TripSummary
              plan={plan}
              trip={trip}
              later={later}
              loading={loading}
              canDelay={times.includes(depart + hour)}
              change={change}
            />
          </div>
          {count > 0 && (
            <TripTimeline
              plan={plan}
              trip={trip}
              active={active}
              select={(i) => selectLeg(i, true)}
            />
          )}
          {trip.error && (
            <p role="status">
              {loading ? 'Getting leg forecasts…' : trip.error}
            </p>
          )}
          {(trip.landCrossing || later.landCrossing) && (
            <p className="warning">
              Possible land crossing in a projection. Add waypoints and check
              the NOAA chart before relying on estimates.
            </p>
          )}
        </div>
        <div className="wrap route-overview">
          {count > 0 && (
            <section aria-label="Route legs">
              <div className="row">
                <h2>Legs</h2>
                <span>Est. arrival</span>
              </div>
              <div className="leg-list" ref={legList}>
                {stops.slice(1).map((to, i) => {
                  const courses = trip.legs.filter(
                    (course) => course.routeIndex === i,
                  )
                  const first = courses[0]
                  const last = courses.at(-1)
                  const arrival = i === count - 1 ? trip.arrival : last?.end
                  const nm = first
                    ? courses.reduce((sum, c) => sum + c.nm, 0)
                    : distance(stops[i], to)
                  return (
                    <button
                      key={i}
                      aria-pressed={active === i}
                      onClick={() => selectLeg(i, true)}
                    >
                      <span className="leg-number">{i + 1}</span>
                      <span>
                        {legEndpoints(plan, i)}
                        <small>
                          {first
                            ? [legSail(courses), courseSummary(courses)]
                                .filter(Boolean)
                                .join(' · ')
                            : 'Direct distance'}
                        </small>
                      </span>
                      <span>{nm.toFixed(1)} nm</span>
                      <strong>{arrival ? eta(arrival, depart) : '—'}</strong>
                    </button>
                  )
                })}
              </div>
            </section>
          )}
          <section className="waypoints" aria-label="Waypoints">
            {!count && <h2>Add a waypoint</h2>}
            {points.length === 12 && !inspecting && (
              <p>12 waypoint limit reached</p>
            )}
            {!!points.length && (
              <>
                <div className="row">
                  <h2>
                    {points.length} waypoint{points.length !== 1 ? 's' : ''}
                  </h2>
                  <button
                    onClick={() => {
                      setSelected(0)
                      change({ points: [], finished: false, round: false })
                    }}
                  >
                    Clear
                  </button>
                </div>
                <div className="waypoint-list">
                  {points.map((p, i) => (
                    <div key={i} className="row point">
                      <span>
                        {i + 1}.{' '}
                        {stopName(p) ??
                          p[1].toFixed(3) +
                            '° N, ' +
                            Math.abs(p[0]).toFixed(3) +
                            '° W'}
                      </span>
                      {!inspecting && (
                        <button
                          aria-label={'Remove waypoint ' + (i + 1)}
                          onClick={() =>
                            change({ points: points.filter((_, j) => j !== i) })
                          }
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
            {!!points.length && (
              <div className="route-ends">
                <span>Start · {harbor.name}</span>
                {home ? (
                  <span className="finish">Finish · {harbor.name}</span>
                ) : (
                  <span>
                    Waypoint {points.length} ·{' '}
                    {stopName(points[points.length - 1]) ?? 'Last plotted'}
                  </span>
                )}
              </div>
            )}
            {!inspecting && (
              <>
                <div className="chips">
                  {harbors
                    .filter((h) => h !== harbor)
                    .map((h) => (
                      <button
                        key={h.name}
                        disabled={
                          points.length === 12 ||
                          distance(
                            points.at(-1) ?? harbor.position,
                            h.position,
                          ) <= 0.02
                        }
                        onClick={() => add(h.position)}
                      >
                        + {h.name}
                      </button>
                    ))}
                </div>
                <details className="stops" open>
                  <summary>Food, drinks & fuel</summary>
                  {harborStops.map((stop) => (
                    <div className="row" key={stop.name}>
                      <button
                        disabled={
                          points.length === 12 ||
                          distance(
                            points.at(-1) ?? harbor.position,
                            stop.position,
                          ) <= 0.02
                        }
                        onClick={() => add(stop.position)}
                      >
                        + {stop.name}
                      </button>
                      <a href={stop.url} target="_blank" rel="noreferrer">
                        {stop.amenities} ↗
                      </a>
                    </div>
                  ))}
                  <small>
                    Approximate approaches. Check guest access and hours. Stop
                    time is excluded.
                  </small>
                </details>
              </>
            )}
          </section>
        </div>
      </section>
      <details className="wrap notices">
        <summary>
          USCG hazards, construction and safety areas · {feeds.notices.length}{' '}
          mapped for the next 24 hours from departure{' '}
          {feeds.partial ? '· Partial coverage' : ''}
        </summary>
        <p>
          Amber areas show selected notices. Check{' '}
          <a href="https://navcen.uscg.gov/msi">all notices</a> and{' '}
          <a href="https://nauticalcharts.noaa.gov/enconline/enconline.html">
            NOAA charts
          </a>{' '}
          for permanent hazards and restrictions.
        </p>
        {feeds.notices.map((item, i) => (
          <details key={i}>
            <summary>{item.properties.title}</summary>
            <p>{item.properties.description}</p>
          </details>
        ))}
      </details>
      {count > 0 && (
        <section className="wrap passage">
          <div className="row">
            <h2>Along your route</h2>
            <label>
              Leg {active + 1} of {count}{' '}
              <input
                aria-label="Explore sailing legs"
                type="range"
                min={0}
                max={count - 1}
                value={active}
                onChange={(e) => selectLeg(+e.target.value)}
              />
            </label>
          </div>
          {trip.failedLeg !== null && (
            <p role="status">
              Estimates stop at leg {trip.failedLeg + 1}.{' '}
              {loading ? 'Checking forecasts…' : trip.error}
            </p>
          )}
          <div className="legs" ref={cards}>
            {stops.slice(1).map((to, i) => {
              const courses = trip.legs.filter((l) => l.routeIndex === i)
              const last = courses.at(-1)
              const direct = distance(stops[i], to)
              return (
                <button
                  key={i}
                  aria-pressed={i === active}
                  onClick={() => selectLeg(i)}
                >
                  <strong>
                    Leg {i + 1} · {legEndpoints(plan, i)}
                  </strong>
                  {home && i === count - 1 && (
                    <span className="finish">Finish · {harbor.name}</span>
                  )}
                  {last ? (
                    <>
                      <strong>{legSail(courses)}</strong>
                      <b>
                        Arrive ~{' '}
                        {eta(i === count - 1 ? trip.arrival : last.end, depart)}
                      </b>
                      {courses.map((l, j) => (
                        <span key={j}>
                          {clock(l.start)} · {Math.round(l.heading) % 360}° true
                          · {l.nm.toFixed(1)} nm ·{' '}
                          {pointOfSail(l.heading, l.wind.direction)}
                          <br />
                          {compass(l.wind.direction)} {number(l.wind.wind)} kt ·{' '}
                          {l.current
                            ? l.site +
                              ' (' +
                              l.current.depth +
                              ' ft) · ' +
                              flow(l.current) +
                              ' kt'
                            : 'Current unavailable'}
                          {l.current?.direction == null ? ' · Wind only' : ''}
                          {l.turn && (
                            <b className={l.turn}>
                              {l.turn} ~ {clock(l.end)}
                            </b>
                          )}
                        </span>
                      ))}
                    </>
                  ) : (
                    <span>
                      {direct.toFixed(1)} nm direct ·{' '}
                      {direct < 0.01
                        ? 'Same location'
                        : loading
                          ? 'Checking forecast…'
                          : 'No estimate'}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          {segments.length > 0 && (
            <p>
              {maneuver?.course.turn === 'Tack'
                ? 'Suggested tack to clear the upwind no-go angle.'
                : maneuver?.course.turn === 'Gybe'
                  ? 'Suggested gybe to connect two broad reaches.'
                  : maneuver?.course.turn === 'Turn'
                    ? 'Suggested course change around mapped land.'
                    : 'Direct sailing angle.'}{' '}
              {next &&
                'Next course ' + (Math.round(next.heading) % 360) + '° true.'}
            </p>
          )}
        </section>
      )}
    </>
  )
}

type Projection = ReturnType<typeof compareSpeeds>

function TripSummary({
  plan,
  trip,
  later,
  loading,
  canDelay,
  change,
}: {
  plan: Plan
  trip: Projection
  later: Projection
  loading: boolean
  canDelay: boolean
  change: (update: Partial<Plan>) => void
}) {
  const { depart } = plan
  const harbor = harbors[plan.harbor]
  const home = isHomecoming(plan)
  const stops = route(plan)
  const miles = trip.arrival
    ? trip.nm
    : stops.slice(1).reduce((sum, to, i) => sum + distance(stops[i], to), 0)
  return (
    <section className="trip-summary">
      <h2>Trip totals</h2>
      <dl aria-label="Trip totals">
        <div>
          <dt>Departure</dt>
          <dd>{clock(depart)}</dd>
          <dd className="date">{day(depart)}</dd>
        </div>
        <div>
          <dt>{home ? 'Back at harbor' : 'Arrival'}</dt>
          <dd>{trip.arrival ? clock(trip.arrival) : '—'}</dd>
          <dd className="date">
            {trip.arrival
              ? day(trip.arrival)
              : !plan.points.length
                ? 'Awaiting first leg'
                : loading
                  ? 'Calculating…'
                  : 'No estimate'}
          </dd>
        </div>
        <div>
          <dt>Duration</dt>
          <dd>{trip.arrival ? duration(trip.arrival - depart) : '—'}</dd>
        </div>
        <div>
          <dt>{trip.arrival ? 'Sailing distance' : 'Direct distance'}</dt>
          <dd>{miles.toFixed(1)} nm</dd>
        </div>
      </dl>
      {plan.points.length > 0 && (
        <details>
          <summary>Compare departures</summary>
          <div className="compare">
            {[trip, later].map((result, index) => (
              <button
                key={index}
                disabled={index === 1 && !canDelay}
                onClick={() => change({ depart: depart + index * hour })}
              >
                <strong>
                  {index ? 'One hour later' : 'Selected'} ·{' '}
                  {clock(depart + index * hour)}
                </strong>
                <b>
                  {plan.round ? 'Back' : 'Arrive'} ~{' '}
                  {result.range
                    ? eta(result.range.earliest, depart) +
                      ' – ' +
                      eta(result.range.latest, depart)
                    : eta(result.arrival, depart)}
                </b>
                {result.arrival ? (
                  <span>
                    {!result.range && (
                      <>
                        Base ETA only · speed range unavailable
                        <br />
                      </>
                    )}
                    {result.nm.toFixed(1)} nm ·{' '}
                    {Math.round(
                      (result.arrival - depart - index * hour) / 60000,
                    )}{' '}
                    min · {result.legs.filter((l) => l.turn).length} maneuvers
                    <br />
                    Peak gust under sail {number(result.peakGust)} kt
                  </span>
                ) : loading ? (
                  'Updating…'
                ) : (
                  result.error || 'No estimate'
                )}
              </button>
            ))}
          </div>
        </details>
      )}
      <details>
        <summary>Sailing assumptions</summary>
        <p>
          Hull speed {hullSpeed(plan).toFixed(1)} kt from{' '}
          {plan.model ? 'published waterline' : '85% of length'}. In 10 kt of
          wind on a beam reach, estimate{' '}
          {reachSpeed(hullSpeed(plan), 10).toFixed(1)} kt through water. Speed
          scales with the square root of the hull speed relative to a Catalina
          30, capped at 88% of hull speed before angle adjustments. This
          approximation omits individual sail plans and trim. Allow{' '}
          {harbor.exit} min per harbor exit or return, 1 min per turn and no
          stopovers. Arrival windows include departures simulated at 15% faster
          and slower speeds through water. The planner holds the starting wind
          direction for each waypoint leg, updates midpoint wind speed hourly
          and local current every 30 minutes, and uses 45° tacks and 150° broad
          reaches. The planner tries shorter boards and detours around mapped
          land. It checks approximate shorelines only. Currents are projected
          along course only within 2 nm of a station with direction data.
          Average speed over ground (SOG) uses the sailed track and excludes
          turns and harbor time. Cross-current drift is omitted. No clearance
          checks.
        </p>
      </details>
    </section>
  )
}
