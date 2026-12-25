import { useEffect, useState } from 'react'
import { boats, harbors, hour, inPlanningArea, type Plan } from './sailing'
import { useFeeds } from './feeds'
import { Conditions, HarborWeather, Timeline, WindOutlook } from './Conditions'
import Planner, { RouteActions } from './Planner'
import './App.css'

const storage = 'sailfrisco.plan.v1'
function initialPlan(): Plan {
  const depart = Math.ceil(Date.now() / hour) * hour
  try {
    const saved = JSON.parse(
      location.hash
        ? decodeURIComponent(location.hash.slice(1))
        : (localStorage.getItem(storage) ?? 'null'),
    )
    if (
      saved &&
      Number.isInteger(saved.harbor) &&
      harbors[saved.harbor] &&
      Number.isInteger(saved.length) &&
      saved.length >= 18 &&
      saved.length <= 55 &&
      (saved.model === '' || boats.some((b) => b[0] === saved.model)) &&
      typeof saved.round === 'boolean' &&
      Array.isArray(saved.points) &&
      saved.points.length <= 12 &&
      saved.points.every(
        (p: unknown) =>
          Array.isArray(p) &&
          p.length === 2 &&
          Number.isFinite(p[0]) &&
          Number.isFinite(p[1]) &&
          inPlanningArea([p[0], p[1]]),
      )
    ) {
      return {
        ...saved,
        directReturn: saved.directReturn === true,
        depart:
          saved.depart >= depart &&
          saved.depart < depart + 96 * hour &&
          saved.depart % hour === 0
            ? saved.depart
            : depart,
      }
    }
  } catch {
    /* Private browsing or invalid share link. */
  }
  return {
    harbor: 0,
    model: '',
    length: 30,
    depart,
    points: [],
    round: false,
    directReturn: true,
  }
}

export default function App() {
  const [plan, setPlan] = useState(initialPlan)
  const [planning, setPlanning] = useState(Boolean(location.hash))
  const [saved, setSaved] = useState(true)
  const feeds = useFeeds(plan, planning)
  useEffect(() => {
    if (plan.depart < feeds.now)
      setPlan((p) => ({ ...p, depart: Math.ceil(feeds.now / hour) * hour }))
  }, [plan.depart, feeds.now])
  function change(update: Partial<Plan>) {
    // Tapping an already selected option on a shared route is not an edit.
    const fields = Object.keys(update) as (keyof Plan)[]
    const changed = fields.filter((key) => plan[key] !== update[key])
    if (!changed.length) return
    const next = { ...plan, ...update }
    setPlan(next)
    if (location.hash && changed.every((key) => key === 'finished')) return
    if (location.hash) history.replaceState(null, '', location.pathname)
    try {
      localStorage.setItem(storage, JSON.stringify(next))
    } catch {
      setSaved(false)
    }
  }
  // Bay zones come first, so a notice covering both areas is counted once.
  const bayCount = feeds.alerts.filter((alert) => alert.bay).length
  const coastalCount = feeds.alerts.length - bayCount
  const advisories = feeds.alerts.length > 0 && (
    <details className="warning" open={!planning}>
      <summary>
        {planning ? (
          <strong>
            NWS · {bayCount} Bay
            {coastalCount > 0 && ' · ' + coastalCount + ' coastal'}
          </strong>
        ) : (
          <strong>
            NWS · {feeds.alerts.length}{' '}
            {feeds.alerts.length === 1 ? 'notice' : 'notices'}
          </strong>
        )}
        {[...new Set(feeds.alerts.map((a) => a.event))].map((event) => (
          <span key={event}>{event}</span>
        ))}
      </summary>
      {feeds.alerts.map((a) => (
        <details key={a.id}>
          <summary>
            {planning && (a.bay ? 'Bay · ' : 'Coastal · ')}
            {a.headline}
          </summary>
          <p>{a.areaDesc}</p>
          {a.description}
        </details>
      ))}
    </details>
  )
  const warnings = (
    <>
      {!!feeds.missing.length && (
        <div className="warning">
          Unavailable or stale ·{' '}
          {[...new Set(feeds.missing.map((p) => p.split('/')[0]))].join(', ')}.
          Retrying automatically.
        </div>
      )}
      {!saved && (
        <div className="warning">
          Storage unavailable. Copy a route link before leaving.
        </div>
      )}
    </>
  )
  const timeline = (
    <Timeline key={plan.harbor} plan={plan} change={change} feeds={feeds} />
  )
  return (
    <>
      <header>
        <nav className="wrap">
          <strong>
            <img src="/sailfrisco.png" alt="" /> SailFrisco
          </strong>
          <button aria-pressed={!planning} onClick={() => setPlanning(false)}>
            Bay conditions
          </button>
          <button aria-pressed={planning} onClick={() => setPlanning(true)}>
            Plan a sail
          </button>
          {planning ? (
            <RouteActions plan={plan} change={change} />
          ) : (
            <>
              <HarborWeather feeds={feeds} />
              <WindOutlook feeds={feeds} />
            </>
          )}
        </nav>
      </header>
      <main>
        {planning ? (
          <>
            {advisories && (
              <div className="wrap planner-alerts">
                <aside
                  className="conditions-alerts"
                  aria-label="Marine advisories"
                >
                  {advisories}
                </aside>
              </div>
            )}
            {warnings}
            <Planner plan={plan} change={change} feeds={feeds} />
            {timeline}
          </>
        ) : (
          <Conditions
            plan={plan}
            change={change}
            feeds={feeds}
            open={() => setPlanning(true)}
          >
            <div className="conditions-row wrap">
              <aside className="conditions-alerts" aria-label="Bay advisories">
                {advisories || (
                  <div className="bay-alert-status" role="status">
                    <strong>NWS · San Francisco Bay</strong>
                    <span>
                      {feeds.bayAlertsReady
                        ? 'No active alerts'
                        : feeds.missing.some((path) =>
                              path.startsWith('alerts/'),
                            )
                          ? 'Alert data unavailable'
                          : 'Checking alerts…'}
                    </span>
                  </div>
                )}
              </aside>
              {timeline}
            </div>
            {warnings}
          </Conditions>
        )}
      </main>
      <footer>
        <div className="wrap">
          For planning only · Check charts, hazards and temporary restrictions
          before departure.
          <div>
            <a href="https://nauticalcharts.noaa.gov/enconline/enconline.html">
              NOAA charts
            </a>
            <a href="https://navcen.uscg.gov/msi">USCG notices</a>
            <a href="https://navcen.uscg.gov/broadcast-notice-to-mariners">
              Broadcast notices
            </a>
            <a href="https://tidesandcurrents.noaa.gov/">NOAA CO-OPS</a>
            <a href="https://www.weather.gov/mtr/">NWS Bay Area</a>
            <a href="https://open-meteo.com/">Weather by Open-Meteo</a>
          </div>
          Under sail scenes are illustrative. Marina maps adapted from{' '}
          <a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">
            USGS The National Map
          </a>
          . Forecast units converted for sailing. NWS PZZ530 / PZZ531 / PZZ540 /
          PZZ545 / PZZ571 zone outlines.
        </div>
      </footer>
    </>
  )
}
