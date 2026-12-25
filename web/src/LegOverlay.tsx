import { useEffect, useRef } from 'react'
import {
  clock,
  compass,
  day,
  distance,
  flow,
  isHomecoming,
  number,
  route,
  legEndpoints,
  firstManeuver,
  legSail,
  pointOfSail,
  type Plan,
  type sail,
} from './sailing'

type Props = {
  view: string
  plan: Plan
  trip: ReturnType<typeof sail>
  active: number
  select: (index: number) => void
  loading: boolean
}

const degrees = (heading: number) =>
  String(Math.round(heading) % 360).padStart(3, '0') + '°'

function Dial({
  label,
  angle,
  value,
  unit,
}: {
  label: string
  angle: number | null
  value: string | number
  unit: string
}) {
  return (
    <div
      className="dial"
      role="img"
      aria-label={label + ', ' + value + ' ' + unit}
    >
      {angle != null && (
        <i
          aria-hidden="true"
          style={{ transform: 'rotate(' + angle + 'deg)' }}
        />
      )}
      <b>{value}</b>
      <small>{unit}</small>
    </div>
  )
}

export default function LegOverlay({
  view,
  plan,
  trip,
  active,
  select,
  loading,
}: Props) {
  const stops = route(plan)
  const count = stops.length - 1
  const courses = trip.legs.filter((l) => l.routeIndex === active)
  const first = courses[0]
  const maneuver = firstManeuver(courses)
  const turnCount = courses.filter((course) => course.turn).length
  const last = courses.at(-1)
  const next = trip.legs.find((l) => l.routeIndex === active + 1)
  const home = isHomecoming(plan)
  const arrival = active === count - 1 ? trip.arrival : last?.end
  const nm = first
    ? courses.reduce((sum, l) => sum + l.nm, 0)
    : distance(stops[active], stops[active + 1])
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const list = strip.current
    if (list) {
      const item = list.children[active] as HTMLElement
      list.scrollLeft =
        item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2
    }
  }, [active, view])
  const passage = view === 'Passage'
  const current = first?.current
  const slack = current && Math.abs(current.speed) < 0.05
  const weather = first && (
    <div className="stage-weather">
      <div className="wind-reading">
        {passage ? (
          <>
            <span>Wind from {compass(first.wind.direction)}</span>
            <Dial
              label={'Wind from ' + compass(first.wind.direction)}
              angle={first.wind.direction}
              value={number(first.wind.wind)}
              unit="kt"
            />
          </>
        ) : (
          <>
            <span>Wind from</span>
            <strong>
              {compass(first.wind.direction)} {number(first.wind.wind)} kt
            </strong>
          </>
        )}
        <div>Gusts {number(first.wind.gust)} kt</div>
      </div>
      <div className="current-reading">
        {passage ? (
          <>
            <span>
              {current?.direction != null && !slack
                ? 'Current to ' + compass(current.direction)
                : 'Current'}
            </span>
            <Dial
              label={
                current ? 'Current ' + flow(current) : 'Current unavailable'
              }
              angle={slack ? null : (current?.direction ?? null)}
              value={current ? Math.abs(current.speed).toFixed(1) : '—'}
              unit="kt"
            />
            <div>
              {!current
                ? 'Unavailable'
                : slack
                  ? 'Near slack'
                  : current.speed > 0
                    ? 'Flood'
                    : 'Ebb'}
            </div>
          </>
        ) : (
          <>
            <span>Current</span>
            <strong>
              {first.current
                ? flow(first.current) +
                  (Math.abs(first.current.speed) >= 0.05 ? ' kt' : '')
                : 'Unavailable'}
            </strong>
          </>
        )}
        {current && (
          <div className="current-site">
            {first.site} · {current.depth} ft
          </div>
        )}
      </div>
    </div>
  )
  return (
    <>
      {view === 'Timeline' && (
        <div ref={strip} className="stage-strip" aria-label="Passage timeline">
          {stops.slice(1).map((_, i) => {
            const stage = trip.legs.filter((l) => l.routeIndex === i)
            const leg = stage[0]
            return (
              <button
                key={i}
                aria-pressed={i === active}
                onClick={() => select(i)}
              >
                <span>
                  {leg ? clock(leg.start) : '—'} ·{' '}
                  {firstManeuver(stage)?.course.turn ??
                    (leg ? 'Direct' : 'No estimate')}
                </span>
                {i + 1}. {legEndpoints(plan, i)}
              </button>
            )
          })}
        </div>
      )}
      <section className="leg-overlay" aria-label="Selected leg briefing">
        <div className="stage-select">
          <button
            aria-label="Previous leg"
            disabled={!active}
            onClick={() => select(active - 1)}
          >
            ‹
          </button>
          <div>
            <span>
              Leg {active + 1} / {count}{' '}
              {home && active === count - 1 && ' · Finish'} · {nm.toFixed(1)} nm
              {!first && ' direct'}
            </span>
            <strong>{legEndpoints(plan, active)}</strong>
            {first && <b>Leg · {legSail(courses)}</b>}
          </div>
          <button
            aria-label="Next leg"
            disabled={active === count - 1}
            onClick={() => select(active + 1)}
          >
            ›
          </button>
        </div>
        <input
          aria-label="Select map leg"
          type="range"
          min={0}
          max={count - 1}
          value={active}
          disabled={count === 1}
          onChange={(e) => select(+e.target.value)}
        />
        {first ? (
          <>
            <div className="navigation">
              {view !== 'Timeline' && (
                <div className="course-reading">
                  {passage && <span>Course</span>}
                  <Dial
                    label="Initial true course"
                    angle={first.heading}
                    value={degrees(first.heading)}
                    unit="True"
                  />
                  {passage && (
                    <div>
                      {pointOfSail(first.heading, first.wind.direction)}
                    </div>
                  )}
                </div>
              )}
              <div className="stage-course" aria-live="polite">
                <span>
                  {day(first.start)} · {clock(first.start)}
                  {arrival && ' – ' + clock(arrival)}
                </span>
                <strong className={maneuver?.course.turn ?? undefined}>
                  {view === 'Timeline' && degrees(first.heading) + ' true · '}
                  {maneuver
                    ? maneuver.course.turn + ' ~ ' + clock(maneuver.course.end)
                    : 'Direct'}
                </strong>
                {maneuver?.following && (
                  <b>Then {degrees(maneuver?.following.heading)} true</b>
                )}
                {turnCount > 1 && <div>{turnCount} maneuvers on this leg</div>}
                {next && last && (
                  <div>
                    At mark ~ {clock(last.end)} · {degrees(next.heading)} true
                  </div>
                )}
              </div>
            </div>
            {view !== 'Helm' && weather}
          </>
        ) : (
          <div className="stage-course">
            {loading
              ? 'Checking forecast…'
              : 'Leg time unavailable · ' + (trip.error || 'No projection')}
          </div>
        )}
      </section>
      {view === 'Helm' && first && (
        <section className="helm-weather" aria-label="Leg conditions">
          <header>Conditions · {clock(first.start)}</header>
          {weather}
        </section>
      )}
    </>
  )
}
