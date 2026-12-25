import { useState } from 'react'
import {
  PiSunDuotone,
  PiCloudSunDuotone,
  PiCloudDuotone,
  PiCloudFogDuotone,
  PiCloudRainDuotone,
  PiCloudSnowDuotone,
  PiCloudLightningDuotone,
  PiCloudSlashDuotone,
  PiThermometerDuotone,
  PiEyeDuotone,
  PiDropDuotone,
  PiSunHorizonDuotone,
} from 'react-icons/pi'
import {
  at,
  number,
  flow,
  day,
  daylightEvents,
  clock,
  compass,
  harbors,
  hour,
  sites,
  type Plan,
} from './sailing'
import type { Feeds } from './feeds'

function sky(code?: number | null) {
  if (code == null) return '—'
  if (code === 0) return 'Clear'
  if (code <= 2) return 'Partly cloudy'
  if (code === 3) return 'Overcast'
  if (code <= 48) return 'Fog'
  if (code <= 57) return 'Drizzle'
  if (code <= 67) return 'Rain'
  if (code <= 77 || code === 85 || code === 86) return 'Snow'
  return code < 95 ? 'Showers' : 'Thunderstorms'
}

const skyIcons = {
  '—': PiCloudSlashDuotone,
  Clear: PiSunDuotone,
  'Partly cloudy': PiCloudSunDuotone,
  Overcast: PiCloudDuotone,
  Fog: PiCloudFogDuotone,
  Drizzle: PiCloudRainDuotone,
  Rain: PiCloudRainDuotone,
  Snow: PiCloudSnowDuotone,
  Showers: PiCloudRainDuotone,
  Thunderstorms: PiCloudLightningDuotone,
}

export function HarborWeather({ feeds }: { feeds: Feeds }) {
  const w = feeds.conditions
  const description = sky(w?.code)
  const nextSun = daylightEvents(feeds.forecast).find(
    (event) => event.time > feeds.now,
  )
  const readings = [
    { label: 'Sky', Icon: skyIcons[description], value: description },
    {
      label: 'Temp',
      Icon: PiThermometerDuotone,
      value: w?.temp == null ? '—' : number(w.temp) + '°F',
    },
    {
      label: 'Visibility',
      Icon: PiEyeDuotone,
      value: w?.visibility == null ? '—' : w.visibility.toFixed(1) + ' mi',
    },
    {
      label: 'Humidity',
      Icon: PiDropDuotone,
      value: w?.humidity == null ? '—' : number(w.humidity) + '%',
    },
    {
      label: nextSun?.label ?? 'Daylight',
      Icon: PiSunHorizonDuotone,
      value: nextSun ? clock(nextSun.time) : '—',
    },
  ]
  return (
    <dl className="harbor-weather" aria-label="Current harbor forecast">
      {readings.map(({ label, Icon, value }) => (
        <div key={label} data-reading={label}>
          <dt>
            <Icon aria-hidden="true" />
            {label}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function WindOutlook({ feeds }: { feeds: Feeds }) {
  const hours = Array.from({ length: 7 }, (_, i) =>
    at(feeds.forecast, feeds.now + i * hour),
  )
  const max = Math.max(20, ...hours.map((w) => w?.gust ?? w?.wind ?? 0))
  return (
    <div className="outlook">
      <div>
        Harbor wind · 6h
        <b>
          {number(hours[0]?.wind)} → {number(hours[6]?.wind)} kt
        </b>
      </div>
      <div className="wind-bars">
        {hours.map((w, i) => (
          <i
            key={i}
            title={
              w
                ? clock(w.time) +
                  ' · ' +
                  number(w.wind) +
                  ' kt, gusts ' +
                  number(w.gust) +
                  ' kt'
                : 'Unavailable'
            }
          >
            <em style={{ height: (100 * (w?.gust ?? 0)) / max + '%' }} />
            <em style={{ height: (100 * (w?.wind ?? 0)) / max + '%' }} />
          </i>
        ))}
      </div>
    </div>
  )
}

function HarborScene({ src }: { src: string }) {
  const [previous, setPrevious] = useState('')
  return (
    <div
      className="scene"
      aria-hidden="true"
      style={{
        backgroundImage: previous ? 'url(' + previous + ')' : undefined,
      }}
    >
      <img
        key={src}
        src={src}
        alt=""
        onLoad={(e) => e.currentTarget.classList.add('ready')}
        onAnimationEnd={() => setPrevious(src)}
      />
    </div>
  )
}

export function Harbor({
  plan,
  change,
}: {
  plan: Plan
  change: (update: Partial<Plan>) => void
}) {
  return (
    <select
      aria-label="Departure harbor"
      value={plan.harbor}
      onChange={(e) => change({ harbor: +e.target.value })}
    >
      {harbors.map((h, i) => (
        <option key={h.name} value={i}>
          {h.name}
        </option>
      ))}
    </select>
  )
}

function Trace({
  points,
  start,
  step,
  scale,
}: {
  points: number[]
  start: number
  step: number
  scale: number
}) {
  const y = (v: number) => 36 - v * scale
  const coords = points
    .map((value, i) => [50 + (start + i * step) * 100, y(value)].join(','))
    .join(' ')
  return (
    <svg
      viewBox="0 0 1000 72"
      width="100%"
      height="72"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <line
        x1="0"
        x2="1000"
        y1="36"
        y2="36"
        stroke="#b1c8ca"
        strokeDasharray="5 4"
      />
      <polyline
        points={coords}
        stroke="#057779"
        strokeWidth="2.5"
        fill="none"
      />
    </svg>
  )
}

export function Timeline({
  feeds,
  plan,
  change,
}: {
  feeds: Feeds
  plan: Plan
  change: (update: Partial<Plan>) => void
}) {
  const [site, setSite] = useState(
    ['SFB1204', 'SFB1212', 'SFB1218', 'SFB1213', 'SFB1210'][plan.harbor],
  )
  const { forecast, tides, now } = feeds
  const currents = feeds.currents[site]
  const daylight = daylightEvents(forecast)
  const departureDay = day(plan.depart)
  const first =
    Math.max(Math.floor(now / hour), Math.floor(plan.depart / hour) - 2) * hour
  const times = Array.from({ length: 10 }, (_, i) => first + i * hour)
  const levels = feeds.levels.filter(
    (t) => t.time >= first - hour / 2 && t.time <= first + 9.5 * hour,
  )
  const speeds = currents.filter(
    (t) => t.time >= first - hour / 2 && t.time <= first + 9.5 * hour,
  )
  const tideEvents = tides.filter(
    (t) => t.time >= first && t.time < first + 12 * hour,
  )
  return (
    <section className="timeline wrap">
      <div className="row">
        <h2>{departureDay}</h2>
        <div className="daylight">
          {daylight
            .filter((event) => day(event.time) === departureDay)
            .map((event) => (
              <span key={event.time}>
                <PiSunHorizonDuotone aria-hidden="true" />
                {event.label} {clock(event.time)}
              </span>
            ))}
        </div>
        <select
          aria-label="Forecast window"
          value={plan.depart}
          onChange={(e) => change({ depart: +e.target.value })}
        >
          {Array.from(
            { length: 96 },
            (_, i) => Math.ceil(now / hour) * hour + i * hour,
          ).map((t) => (
            <option key={t} value={t}>
              {day(t)} · {clock(t)}
            </option>
          ))}
        </select>
      </div>
      <div className="scroll">
        <div className="hours">
          <div className="labels">
            <strong>Departure</strong>
            <strong>
              Wind / gusts<small>Forecast · kt</small>
            </strong>
            <strong>
              Temperature<small>Forecast · °F</small>
            </strong>
            <strong>
              Current
              <small>{sites.find((s) => s.id === site)?.name} · kt</small>
            </strong>
          </div>
          {times.map((time) => {
            const sun = daylight.find(
              (event) => event.time >= time && event.time < time + hour,
            )
            const w = at(forecast, time)
            const c = at(currents, time, hour / 2)
            return (
              <button
                key={time}
                disabled={
                  time < now || time >= Math.ceil(now / hour) * hour + 96 * hour
                }
                aria-pressed={time === plan.depart}
                onClick={() => change({ depart: time })}
              >
                <b>
                  {clock(time).replace(':00', '')}
                  {sun && (
                    <small
                      className="sun-event"
                      aria-label={sun.label + ' ' + clock(sun.time)}
                    >
                      <PiSunHorizonDuotone aria-hidden="true" />
                      {sun.label === 'Sunrise' ? '↑' : '↓'} {clock(sun.time)}
                    </small>
                  )}
                </b>
                <span>
                  {number(w?.wind)} / {number(w?.gust)}
                  <small>{compass(w?.direction ?? null)}</small>
                  <i
                    style={{ width: Math.min(100, (w?.wind ?? 0) * 3) + '%' }}
                  />
                </span>
                <span>
                  {number(w?.temp)}°<small>{sky(w?.code ?? null)}</small>
                </span>
                <span>{flow(c)}</span>
              </button>
            )
          })}
        </div>
        {levels.length > 0 && (
          <div className="trace">
            <strong>
              Tide height<small>ft MLLW</small>
            </strong>
            <Trace
              points={levels.map((t) => t.height)}
              start={(levels[0].time - first) / hour}
              step={0.1}
              scale={4}
            />
            <div>
              {times.map((t) => (
                <span key={t}>
                  {at(levels, t, hour / 10)?.height.toFixed(1)}
                </span>
              ))}
            </div>
          </div>
        )}
        {speeds.length > 0 && (
          <div className="trace">
            <strong>
              Current<small>+ flood / − ebb</small>
            </strong>
            <Trace
              points={speeds.map((t) => t.speed)}
              start={(speeds[0].time - first) / hour}
              step={0.5}
              scale={6}
            />
          </div>
        )}
      </div>
      <div className="row stations">
        <label>
          Current prediction{' '}
          <select value={site} onChange={(e) => setSite(e.target.value)}>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>{' '}
          {currents.length > 0 && currents[0].depth + ' ft depth'}
        </label>
        <span>{harbors[plan.harbor].name} tides · ft MLLW</span>
      </div>
      <div className="events">
        {tideEvents.length
          ? tideEvents.map((t) => (
              <span key={t.time}>
                {t.high ? 'High' : 'Low'} <b>{clock(t.time)}</b> ·{' '}
                {t.height.toFixed(1)} ft
              </span>
            ))
          : 'Tide predictions unavailable'}
      </div>
    </section>
  )
}
export function Conditions({
  plan,
  change,
  feeds,
  open,
  children,
}: {
  plan: Plan
  change: (update: Partial<Plan>) => void
  feeds: Feeds
  children: React.ReactNode
  open: () => void
}) {
  const [art, setArt] = useState(() => {
    try {
      return localStorage.getItem('sailfrisco.art') === 'topo' ? 'topo' : 'sail'
    } catch {
      return 'sail'
    }
  })
  function chooseArt(style: string) {
    setArt(style)
    try {
      localStorage.setItem('sailfrisco.art', style)
    } catch {
      // Private browsing can limit storage to this view.
    }
  }
  const image = harbors[plan.harbor].image
  const { now, forecast, conditions: w, observed, updated } = feeds
  const peak = forecast
    .filter((h) => h.time > now && h.time <= now + 6 * hour && h.gust != null)
    .sort((a, b) => b.gust! - a.gust!)[0]
  const tide = feeds.tides.find((t) => t.time > now)
  return (
    <>
      <section className="hero">
        <HarborScene src={'/harbors/' + image + '-' + art + '.webp'} />
        <div className="wrap">
          <strong className="eyebrow">
            {day(now)} · {clock(now)} Pacific
          </strong>
          <h1>
            <Harbor plan={plan} change={change} />
          </h1>
          <div className="wind">
            {number(w?.wind)} kt {compass(w?.direction ?? null)}{' '}
            <span>Gusts {number(w?.gust)} kt</span>
          </div>
          <p className="sub">
            {w && updated
              ? 'Harbor forecast · Fetched ' + clock(updated)
              : feeds.loading
                ? 'Loading forecast…'
                : 'Forecast unavailable'}
          </p>
          <p>
            {peak && (
              <>
                Next 6 hours · Gusts up to {number(peak.gust)} kt at{' '}
                {clock(peak.time)}.<br />
              </>
            )}
            {tide && (
              <>
                Next {tide.high ? 'high' : 'low'} tide at {clock(tide.time)} ·{' '}
                {tide.height.toFixed(1)} ft MLLW.
              </>
            )}
          </p>
          <div className="hero-actions">
            <button className="primary" onClick={open}>
              Plan a sail →
            </button>
            <div
              className="art-picker"
              role="group"
              aria-label="Harbor artwork"
            >
              <button
                aria-pressed={art === 'sail'}
                onClick={() => chooseArt('sail')}
              >
                Under sail
              </button>
              <button
                aria-pressed={art === 'topo'}
                onClick={() => chooseArt('topo')}
              >
                Marina map
              </button>
            </div>
          </div>
        </div>
      </section>
      <div className="wrap">
        <div className="conditions-alerts">{children}</div>
        <div className="observation">
          <strong>San Francisco station · NOAA</strong>{' '}
          {observed
            ? 'Observed ' +
              clock(observed.time) +
              ' · ' +
              number(observed.wind) +
              ' kt ' +
              compass(observed.direction) +
              ' · Gusts ' +
              number(observed.gust) +
              ' kt'
            : 'Recent wind observation unavailable'}
        </div>
      </div>
    </>
  )
}
