import { PiWindBold, PiWavesBold } from 'react-icons/pi'
import { useEffect, useRef } from 'react'
import {
  clock,
  compass,
  day,
  distance,
  flow,
  hour,
  type Leg,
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
  alternative?: number
  departAt: (time: number) => void
}

const degrees = (heading: number) =>
  String(Math.round(heading) % 360).padStart(3, '0') + '°'

function CourseDial({ heading }: { heading: number }) {
  return (
    <div
      className="dial"
      role="img"
      aria-label={'Initial true course, ' + degrees(heading)}
    >
      <i
        aria-hidden="true"
        style={{ transform: 'rotate(' + heading + 'deg)' }}
      />
      <b>{degrees(heading)}</b>
      <small>True</small>
    </div>
  )
}

function LegMetrics({ courses, nm }: { courses: Leg[]; nm: number }) {
  const elapsed = courses[courses.length - 1].end - courses[0].start
  const minutes = Math.max(1, Math.round(elapsed / 60000))
  const duration =
    minutes < 60
      ? minutes + ' min'
      : Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
  const sailing = courses.reduce((sum, c) => sum + c.end - c.start, 0)
  const waterMiles = courses.reduce((sum, c) => sum + c.waterMiles, 0)
  const speed = (waterMiles * hour) / sailing
  return (
    <dl className="leg-metrics" aria-label="Selected leg estimates">
      <div>
        <dt>Distance</dt>
        <dd>{nm.toFixed(1)} nm</dd>
      </div>
      <div>
        <dt>Leg time</dt>
        <dd>{duration}</dd>
      </div>
      <div>
        <dt>Point of sail</dt>
        <dd>{pointOfSail(courses[0].heading, courses[0].wind.direction)}</dd>
      </div>
      <div>
        <dt>Avg boat speed</dt>
        <dd title="Average through water while sailing">
          {speed.toFixed(1)} kt
        </dd>
      </div>
    </dl>
  )
}

export default function LegOverlay({
  view,
  plan,
  trip,
  active,
  select,
  loading,
  alternative,
  departAt,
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
        {passage && <PiWindBold aria-hidden="true" />}
        <div>
          <span>Wind from {compass(first.wind.direction)}</span>
          <strong>{number(first.wind.wind)} kt</strong>
          Gusts {number(first.wind.gust)} kt
        </div>
      </div>
      <div className="current-reading">
        {passage && <PiWavesBold aria-hidden="true" />}
        <div>
          <span>
            {current?.direction != null && !slack
              ? 'Current to ' + compass(current.direction)
              : 'Current'}
          </span>
          <strong>
            {current ? flow(current) + (slack ? '' : ' kt') : 'Unavailable'}
          </strong>
          {current && (
            <div className="current-site">
              {first.site} · {current.depth} ft
            </div>
          )}
        </div>
      </div>
    </div>
  )
  const course = first && (
    <div className="course-reading">
      <CourseDial heading={first.heading} />
    </div>
  )
  const briefing = first && (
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
        <b>Then {degrees(maneuver.following.heading)} true</b>
      )}
      {turnCount > 1 && <div>{turnCount} maneuvers on this leg</div>}
      {next && last && (
        <div>
          At mark ~ {clock(last.end)} · {degrees(next.heading)} true
        </div>
      )}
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
              {home && active === count - 1 && ' · Finish'}
              {(!passage || !first) && ' · ' + nm.toFixed(1) + ' nm'}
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
        {!first ? (
          <div className="stage-course no-estimate">
            {loading ? (
              'Checking forecast…'
            ) : (
              <>
                {trip.failedLeg != null && active > trip.failedLeg && (
                  <strong>Timing depends on leg {trip.failedLeg + 1}.</strong>
                )}
                {trip.error || 'No projection'}
                {alternative != null && (
                  <button onClick={() => departAt(alternative)}>
                    Depart {day(alternative)} · {clock(alternative)}
                  </button>
                )}
              </>
            )}
          </div>
        ) : passage ? (
          <>
            <section
              className="instruments"
              aria-label="Course and conditions at leg start"
            >
              {course}
              {weather}
            </section>
            <LegMetrics courses={courses} nm={nm} />
            {briefing}
          </>
        ) : (
          <>
            <div className="navigation">
              {view === 'Helm' && course}
              {briefing}
            </div>
            {view === 'Timeline' && weather}
          </>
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
