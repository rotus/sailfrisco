import { PiWindBold, PiWavesBold } from 'react-icons/pi'
import { useEffect, useRef } from 'react'
import {
  clock,
  compass,
  day,
  distance,
  flow,
  legSpeeds,
  type Leg,
  isHomecoming,
  number,
  route,
  legEndpoints,
  firstManeuver,
  legSail,
  courseSummary,
  duration,
  type Plan,
  type sail,
} from './sailing'

type Props = {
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

function LegMetrics({
  courses,
  nm,
  arrival,
}: {
  courses: Leg[]
  nm: number
  arrival?: number | null
}) {
  const { ground, water, effect, coverage } = legSpeeds(courses)
  const change =
    Math.abs(effect) < 0.05
      ? '0.0'
      : (effect > 0 ? '+' : '−') + Math.abs(effect).toFixed(1)
  return (
    <dl className="leg-metrics" aria-label="Selected leg estimates">
      <div>
        <dt>Distance</dt>
        <dd>{nm.toFixed(1)} nm</dd>
      </div>
      <div>
        <dt>Leg time</dt>
        <dd>{arrival ? duration(arrival - courses[0].start) : '—'}</dd>
      </div>
      <div>
        <dt>Point of sail</dt>
        <dd>{legSail(courses)}</dd>
      </div>
      <div className="ground-speed">
        <dt>Avg SOG</dt>
        <dd>{ground.toFixed(1)} kt</dd>
      </div>
      <div className="speed-breakdown">
        <dt>Speed over ground while sailing</dt>
        <dd>
          {water.toFixed(1)} kt through water
          <br />
          {coverage === 'none' ? (
            'Current unavailable · wind only'
          ) : (
            <>
              Current {change} kt
              {coverage === 'partial' && ' · partial coverage'}
            </>
          )}
        </dd>
      </div>
    </dl>
  )
}

export default function LegPanel({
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
  const summary = courseSummary(courses)
  const last = courses.at(-1)
  const next = trip.legs.find((l) => l.routeIndex === active + 1)
  const home = isHomecoming(plan)
  const arrival = active === count - 1 ? trip.arrival : last?.end
  const nm = first
    ? courses.reduce((sum, l) => sum + l.nm, 0)
    : distance(stops[active], stops[active + 1])
  const current = first?.current
  const slack = current && Math.abs(current.speed) < 0.05
  const weather = first && (
    <div className="stage-weather">
      <div className="wind-reading">
        <PiWindBold aria-hidden="true" />
        <div>
          <span>Wind from {compass(first.wind.direction)}</span>
          <strong>{number(first.wind.wind)} kt</strong>
          Gusts {number(first.wind.gust)} kt
        </div>
      </div>
      <div className="current-reading">
        <PiWavesBold aria-hidden="true" />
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
        {maneuver
          ? maneuver.course.turn + ' ~ ' + clock(maneuver.course.end)
          : 'Direct'}
      </strong>
      {maneuver?.following && (
        <b>Then {degrees(maneuver.following.heading)} true</b>
      )}
      {summary && <div className="course-summary">{summary}</div>}
      {next && last && (
        <div>
          At mark ~ {clock(last.end)} · {degrees(next.heading)} true
        </div>
      )}
    </div>
  )
  return (
    <section className="leg-panel" aria-label="Selected leg briefing">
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
            {!first && ' · ' + nm.toFixed(1) + ' nm'}
            {!first && ' direct'}
          </span>
          <strong>{legEndpoints(plan, active)}</strong>
        </div>
        <button
          aria-label="Next leg"
          disabled={active === count - 1}
          onClick={() => select(active + 1)}
        >
          ›
        </button>
      </div>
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
      ) : (
        <>
          <section
            className="instruments"
            aria-label="Course and conditions at leg start"
          >
            {course}
            {weather}
          </section>
          <LegMetrics courses={courses} nm={nm} arrival={arrival} />
          {briefing}
        </>
      )}
    </section>
  )
}

export function TripTimeline({
  plan,
  trip,
  active,
  select,
}: Pick<Props, 'plan' | 'trip' | 'active' | 'select'>) {
  const stops = route(plan)
  const count = stops.length - 1
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const list = strip.current
    const item = list?.children[active] as HTMLElement | undefined
    if (list && item)
      list.scrollLeft =
        item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2
  }, [active, count])
  return (
    <section className="trip-timeline" aria-label="Passage timeline">
      <div className="timeline-controls">
        <strong>Timeline</strong>
        <span>{clock(plan.depart)}</span>
        <input
          aria-label="Select map leg"
          aria-valuetext={legEndpoints(plan, active)}
          type="range"
          min={0}
          max={count - 1}
          value={active}
          disabled={count === 1}
          onChange={(e) => select(+e.target.value)}
        />

        <span>{trip.arrival ? clock(trip.arrival) : '—'}</span>
      </div>
      <div ref={strip} className="stage-strip">
        {stops.slice(1).map((_, i) => {
          const stage = trip.legs.filter((l) => l.routeIndex === i)
          const first = stage[0]
          return (
            <button
              key={i}
              aria-pressed={i === active}
              onClick={() => select(i)}
            >
              <span>
                {first ? clock(first.start) : '—'} ·{' '}
                {firstManeuver(stage)?.course.turn ??
                  (first ? 'Direct' : 'No estimate')}
              </span>
              {i + 1}. {legEndpoints(plan, i)}
            </button>
          )
        })}
      </div>
    </section>
  )
}
