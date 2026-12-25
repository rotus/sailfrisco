import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { WindControl } from './WindLines'
import {
  clock,
  day,
  duration,
  hour,
  route,
  grid,
  midpoint,
  sail,
  type Weather,
  type Point,
} from './sailing'

vi.mock('./BayMap', () => ({
  default: ({
    inspecting,
    returnToStart,
    add,
    move,
  }: {
    inspecting: boolean
    returnToStart: () => void
    add: (p: Point) => void
    move: (index: number, p: Point) => void
  }) => (
    <>
      <WindControl key={inspecting ? 'inspect' : 'plot'} initial={inspecting}>
        Wind field
      </WindControl>
      <button onClick={() => move(0, [-122.398, 37.8105])}>Drag east</button>
      <button onClick={() => move(0, [-122.44, 37.82])}>Drop in place</button>
      <button onClick={returnToStart}>Start pin</button>
      <button onClick={() => add([-122.465, 37.8105])}>West mark</button>
      <button onClick={() => add([-122.398, 37.8105])}>East mark</button>
      <button onClick={() => add([-122.375, 37.849])}>Open water</button>
    </>
  ),
}))
beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      const time = Math.floor(Date.now() / hour) * hour
      const data = path.includes('weather')
        ? Array.from({ length: 36 }, (_, i) => ({
            time: time + i * hour,
            wind: 12,
            direction: 270,
            gust: 16,
            temp: 59,
            humidity: 74,
            sunrise: time - hour,
            sunset: time + 5 * hour,
            visibility: 0.62,
            code: 2,
          }))
        : path.includes('alerts')
          ? { alerts: [] }
          : []
      return {
        ok: !path.includes('tides'),
        json: async () => ({ updated: Date.now(), data }),
      }
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it('shows the forecast even when tides fail', async () => {
  render(<App />)
  const header = within(screen.getByRole('navigation'))
  const weather = within(header.getByLabelText('Current harbor forecast'))
  expect(await weather.findByText('0.6 mi')).toBeVisible()
  expect(weather.getByText('Partly cloudy')).toBeVisible()
  expect(weather.getByText('59°F')).toBeVisible()
  expect(weather.getByText('74%')).toBeVisible()
  expect(weather.getByText('Sunset')).toBeVisible()
  expect(screen.getByLabelText(/^Sunset /)).toBeVisible()
  expect(screen.queryByText('Pressure')).toBeNull()
  expect(screen.getByText(/Unavailable or stale · tides/)).toBeVisible()
})
it('plans a round trip and remembers a boat and waypoints', async () => {
  const view = render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Plan a sail' }))
  fireEvent.change(screen.getByLabelText('Boat'), {
    target: { value: 'Islander 36' },
  })
  fireEvent.click(screen.getByText('+ Sausalito'))
  fireEvent.click(screen.getByRole('checkbox'))
  const comparison = screen.getByText('Compare departures')
  expect(comparison.closest('details')).not.toHaveAttribute('open')
  fireEvent.click(comparison)
  await waitFor(() => expect(screen.getAllByText(/Back ~ \d/)).toHaveLength(2))
  view.unmount()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Plan a sail' }))
  expect(screen.getByLabelText('Boat')).toHaveValue('Islander 36')
  fireEvent.click(screen.getByText('Edit route'))
  expect(screen.getByLabelText('Remove waypoint 1')).toBeVisible()
  fireEvent.click(screen.getByText('Clear'))
  expect(screen.queryByLabelText('Remove waypoint 1')).toBeNull()
  await screen.findByText(/Unavailable or stale/)
})

it('keeps all waypoint legs selectable without forecasts and reveals the selected card', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: false })),
  )
  localStorage.setItem(
    'sailfrisco.plan.v1',
    JSON.stringify({
      points: Array.from({ length: 10 }, (_, i) => [
        -122.44,
        37.814 + i * 0.002,
      ]),
      harbor: 0,
      length: 30,
      model: '',
      round: false,
    }),
  )
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Plan a sail' }))
  await screen.findByText(/Estimates stop at leg 1.*Wind forecast/)
  const summary = within(screen.getByLabelText('Trip totals'))
  expect(summary.getByText('Direct distance')).toBeVisible()
  expect(summary.getByText('No estimate')).toBeVisible()
  const slider = screen.getByLabelText('Explore sailing legs')
  const last = screen
    .getByText('Leg 10 · Waypoint 9 → Waypoint 10')
    .closest('button')!
  last.scrollIntoView = vi.fn()
  fireEvent.change(slider, { target: { value: '9' } })
  expect(last).toHaveAttribute('aria-pressed', 'true')
  expect(last.scrollIntoView).toHaveBeenCalledWith({
    inline: 'nearest',
    block: 'nearest',
  })
  fireEvent.click(screen.getByRole('checkbox'))
  expect(slider).toHaveAttribute('max', '19')
  expect(screen.getByText('Leg 20 · Waypoint 1 → San Francisco')).toBeVisible()
})

it('switches artwork for each harbor and remembers the selected style', async () => {
  localStorage.setItem('sailfrisco.art', 'print')
  const view = render(<App />)
  const scene = () =>
    view.container.querySelector<HTMLImageElement>('.hero .scene img')!.src
  expect(scene()).toContain('sf-sail.webp')
  const first = view.container.querySelector('.scene img')!
  fireEvent.load(first)
  expect(first).toHaveClass('ready')
  fireEvent.animationEnd(first)
  fireEvent.click(screen.getByText('Marina map'))
  expect(scene()).toContain('sf-topo.webp')
  expect(first.parentElement).toBeNull()
  expect(
    view.container.querySelector<HTMLElement>('.scene')!.style.backgroundImage,
  ).toContain('sf-sail.webp')
  fireEvent.change(screen.getByLabelText('Departure harbor'), {
    target: { value: '3' },
  })
  expect(scene()).toContain('alameda-topo.webp')
  await screen.findByText('0.6 mi')
  view.unmount()
  render(<App />)
  expect(screen.getByText('Marina map')).toHaveAttribute('aria-pressed', 'true')
  await screen.findByText('0.6 mi')
})

it('closes a multi-stop route without adding a waypoint', async () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Plan a sail' }))
  fireEvent.click(screen.getByText('+ Tiburon'))
  fireEvent.click(screen.getByText('+ Ayala Cove'))
  expect(screen.getByText('Leg 2 · Tiburon → Ayala Cove')).toBeVisible()
  expect(screen.queryByText(/Finish ·/)).toBeNull()
  fireEvent.click(screen.getByRole('checkbox'))
  expect(screen.getByText('Leg 3 · Ayala Cove → San Francisco')).toBeVisible()
  expect(screen.getByText('2 waypoints')).toBeVisible()
  expect(screen.getByText('Start · San Francisco')).toBeVisible()
  expect(screen.getAllByText('Finish · San Francisco')).toHaveLength(2)
  fireEvent.change(screen.getByLabelText('Return route'), {
    target: { value: 'retrace' },
  })
  expect(screen.getByText('Leg 4 · Tiburon → San Francisco')).toBeVisible()
  await screen.findByText(/Unavailable or stale/)
})

it('keeps a shared direct return and the saved plan intact on repeated Start clicks', async () => {
  const key = 'sailfrisco.plan.v1'
  const saved = JSON.stringify({
    harbor: 0,
    model: '',
    length: 30,
    round: false,
    points: [],
  })
  localStorage.setItem(key, saved)
  location.hash = encodeURIComponent(
    JSON.stringify({
      harbor: 1,
      model: '',
      length: 30,
      round: true,
      directReturn: true,
      points: [[-122.44, 37.82]],
    }),
  )
  const shared = location.hash
  try {
    render(<App />)
    fireEvent.click(await screen.findByText('Start pin'))
    fireEvent.click(screen.getByText('Edit route'))
    fireEvent.click(screen.getByText('Drop in place'))
    expect(location.hash).toBe(shared)
    expect(localStorage.getItem(key)).toBe(saved)
    fireEvent.click(screen.getByText('Finish route'))
    expect(location.hash).toBe(shared)
    expect(localStorage.getItem(key)).toBe(saved)
    fireEvent.click(screen.getByText('Edit route'))
    fireEvent.click(screen.getByText('Start pin'))
    expect(location.hash).toBe(shared)
    expect(localStorage.getItem(key)).toBe(saved)
    fireEvent.change(screen.getByLabelText('Return route'), {
      target: { value: 'retrace' },
    })
    expect(location.hash).toBe('')
    expect(JSON.parse(localStorage.getItem(key)!).directReturn).toBe(false)
    fireEvent.click(screen.getByText('Start pin'))
    expect(JSON.parse(localStorage.getItem(key)!).directReturn).toBe(false)
    fireEvent.click(screen.getByText('Edit route'))
    fireEvent.click(screen.getByText('Start pin'))
    expect(JSON.parse(localStorage.getItem(key)!).directReturn).toBe(true)
  } finally {
    history.replaceState(null, '', location.pathname)
  }
})

it('shows maneuvers with a synchronized timeline and inspects a finished one-way route until edited', async () => {
  render(<App />)
  fireEvent.click(screen.getByText('Plan a sail'))
  fireEvent.click(await screen.findByText('West mark'))
  const overlay = within(screen.getByLabelText('Selected leg briefing'))
  await overlay.findByText(/^Tack ~/)
  expect(overlay.getByText('Upwind')).toBeVisible()
  expect(overlay.getByLabelText(/^Initial true course/)).toBeVisible()
  expect(overlay.getByText('Wind from W').parentElement).toHaveTextContent('12')
  expect(overlay.getByText('Current').parentElement).toHaveTextContent(
    'Unavailable',
  )
  expect(screen.getByLabelText('Trip totals')).toBeVisible()
  fireEvent.click(screen.getByText('East mark'))
  await overlay.findByText(/^Gybe ~/)
  expect(screen.queryByText('Wind field')).toBeNull()
  fireEvent.click(screen.getByText('Finish route'))
  expect(screen.getByText('Wind field')).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Wind' }))
  expect(screen.queryByText('Wind field')).toBeNull()
  expect(overlay.getByText(/gybes? · Broad reaches/)).toBeVisible()
  const metrics = within(overlay.getByLabelText('Selected leg estimates'))
  expect(metrics.getByText('Downwind')).toBeVisible()
  expect(metrics.getByText(/nm$/)).toBeVisible()
  expect(metrics.getByText(/min$|[0-9]m$/, { selector: 'dd' })).toBeVisible()
  expect(metrics.getByText('Avg SOG')).toBeVisible()
  expect(metrics.getByText(/Current unavailable · wind only/)).toBeVisible()
  expect(metrics.getByText(/kt$/)).toBeVisible()
  const timeline = within(screen.getByLabelText('Passage timeline'))
  expect(timeline.getByLabelText('Select map leg')).toHaveValue('1')
  fireEvent.click(screen.getByText('West mark'))
  expect(overlay.getByText(/^Tack ~/)).toBeVisible()
  expect(timeline.getByLabelText('Select map leg')).toHaveValue('0')
  expect(screen.getByLabelText('Passage timeline')).toBeVisible()
  fireEvent.click(screen.getByText('Open water'))
  expect(screen.getByText('2 waypoints')).toBeVisible()
  expect(screen.getByLabelText('Select map leg')).toHaveValue('1')
  fireEvent.click(screen.getByText('Edit route'))
  fireEvent.click(screen.getByText('Open water'))
  expect(screen.getByText('3 waypoints')).toBeVisible()
  await overlay.findByText(/Wind from/)
})

it('offers a working departure after calm wind and applies it on request', async () => {
  const depart = Math.ceil(Date.now() / hour) * hour
  const forecast = Array.from({ length: 12 }, (_, i) => ({
    time: depart + i * hour,
    wind: i < 2 ? 0 : 12,
    direction: 270,
    gust: 14,
  }))
  vi.stubGlobal('fetch', async (path: string) => ({
    ok: true,
    json: async () => ({
      updated: Date.now(),
      data: path.includes('weather')
        ? forecast
        : path.includes('alerts')
          ? { alerts: [] }
          : [],
    }),
  }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Plan a sail' }))
  fireEvent.click(screen.getByText('+ Sausalito'))
  const overlay = within(screen.getByLabelText('Selected leg briefing'))
  const alternative = await overlay.findByRole('button', { name: /^Depart / })
  expect(overlay.getByText(/Calm wind/)).toBeVisible()
  fireEvent.click(alternative)
  expect(await overlay.findByLabelText('Selected leg estimates')).toBeVisible()
})

it('keeps whole-trip totals across legs and timeline selections on a shared Sausalito return', async () => {
  const plan = {
    harbor: 1,
    model: 'Catalina 425',
    length: 42,
    depart: Math.ceil(Date.now() / hour) * hour,
    points: [
      [-122.44653, 37.83176],
      [-122.35027, 37.82899],
      [-122.3725, 37.86964],
      [-122.40292, 37.88934],
    ] as Point[],
    round: true,
    directReturn: true,
    finished: true,
  }
  const forecast = Array.from({ length: 24 }, (_, i) => ({
    time: plan.depart + i * hour,
    wind: 12,
    direction: 47,
    gust: 15,
  })) as Weather[]
  const stops = route(plan)
  const weather = Object.fromEntries(
    stops.slice(1).map((to, i) => [grid(midpoint(stops[i], to)), forecast]),
  )
  const trip = sail(plan, weather, {})
  expect(trip.arrival).toBeTruthy()
  vi.stubGlobal('fetch', async (path: string) => ({
    ok: true,
    json: async () => ({
      updated: Date.now(),
      data: path.includes('weather')
        ? forecast
        : path.includes('alerts')
          ? { alerts: [] }
          : [],
    }),
  }))
  location.hash = encodeURIComponent(JSON.stringify(plan))
  try {
    render(<App />)
    const totals = within(screen.getByLabelText('Trip totals'))
    expect(await totals.findByText('Sailing distance')).toBeVisible()
    expect(totals.getByText(clock(plan.depart))).toBeVisible()
    expect(totals.getByText(clock(trip.arrival!))).toBeVisible()
    expect(totals.getAllByText(day(trip.arrival!)).length).toBeGreaterThan(0)
    expect(
      totals.getByText(duration(trip.arrival! - plan.depart)),
    ).toBeVisible()
    expect(totals.getByText(trip.nm.toFixed(1) + ' nm')).toBeVisible()
    const before = screen.getByLabelText('Trip totals').textContent
    const legs = within(screen.getByLabelText('Route legs'))
    fireEvent.click(
      legs.getByRole('button', { name: /Waypoint 4 → Sausalito/ }),
    )
    const overlay = screen.getByLabelText('Selected leg briefing')
    expect(overlay).toHaveTextContent('Downwind')
    expect(overlay).toHaveTextContent('5 gybes · Broad reaches')
    const timeline = within(screen.getByLabelText('Passage timeline'))
    const slider = timeline.getByRole('slider')
    expect(slider).toHaveValue('4')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(overlay).toHaveTextContent('Waypoint 1 → Waypoint 2')
    expect(legs.getAllByRole('button')[1]).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    fireEvent.click(timeline.getAllByRole('button')[4])
    expect(overlay).toHaveTextContent('Waypoint 4 → Sausalito')
    expect(screen.getByLabelText('Trip totals').textContent).toBe(before)
  } finally {
    history.replaceState(null, '', location.pathname)
  }
})

it('loads a shared offshore route with coastal alerts and GPS waypoints', async () => {
  const plan = {
    harbor: 0,
    points: [
      [-122.56, 37.8],
      [-122.98, 37.71],
    ],
    model: '',
    length: 35,
    round: false,
    finished: true,
  }
  location.hash = encodeURIComponent(JSON.stringify(plan))
  try {
    render(<App />)
    expect(
      await within(screen.getByLabelText('Trip totals')).findByText(
        'Sailing distance',
      ),
    ).toBeVisible()
    expect(screen.getByText(/37.710° N, 122.980° W/)).toBeVisible()
    expect(fetch).toHaveBeenCalledWith('/api/alerts/PZZ540', expect.anything())
    expect(fetch).toHaveBeenCalledWith('/api/alerts/PZZ545', expect.anything())
    expect(fetch).toHaveBeenCalledWith('/api/alerts/PZZ571', expect.anything())
  } finally {
    history.replaceState(null, '', location.pathname)
  }
})

it('groups duplicate Bay advisories beside the hourly forecast', async () => {
  const alert = {
    id: 'one',
    event: 'Gale Warning',
    headline: 'Gale until noon',
    expires: new Date(Date.now() + hour).toISOString(),
  }
  const normal = fetch
  vi.stubGlobal('fetch', (url: string) =>
    url.includes('alerts')
      ? Promise.resolve({
          ok: true,
          json: async () => ({
            data: {
              alerts: url.endsWith('PZZ540')
                ? [alert, { ...alert, id: 'two', headline: 'Offshore gale' }]
                : [alert],
            },
            updated: Date.now(),
          }),
        })
      : normal(url),
  )
  render(<App />)
  const notices = screen.getByLabelText('Bay advisories')
  await within(notices).findByText('Gale Warning')
  expect(notices).toHaveTextContent('NWS · 1 notice')
  expect(notices.parentElement).toContainElement(
    screen.getByLabelText('Forecast window'),
  )
  expect(within(notices).getByText('Gale until noon')).toBeVisible()
  fireEvent.click(within(notices).getByText('Gale Warning'))
  expect(within(notices).getByText('Gale until noon')).not.toBeVisible()

  fireEvent.click(screen.getByRole('button', { name: 'Plan a sail' }))
  const marine = await screen.findByLabelText('Marine advisories')
  expect(
    await within(marine).findByText('NWS · 1 Bay · 1 coastal'),
  ).toBeVisible()
  expect(within(marine).getByText('Coastal · Offshore gale')).not.toBeVisible()
  fireEvent.click(within(marine).getByText('Gale Warning'))
  expect(within(marine).getByText('Coastal · Offshore gale')).toBeVisible()
  expect(marine).toHaveClass('conditions-alerts')
  expect(marine).toHaveTextContent('Gale Warning')
  expect(
    within(screen.getByRole('navigation')).getByText('Share route'),
  ).toBeVisible()
  expect(screen.getByText(/━━ Selected leg/).closest('.map-stage')).toBeTruthy()
})

it('updates GPS and trip estimates on a move and locks the finished route', async () => {
  render(<App />)
  fireEvent.click(screen.getByText('Plan a sail'))
  fireEvent.click(await screen.findByText('West mark'))
  const distance = await screen.findByText('Sailing distance')
  const original = distance.nextElementSibling?.textContent
  fireEvent.click(screen.getByText('Drag east'))
  expect(screen.getByText(/122.398° W/)).toBeVisible()
  await waitFor(() =>
    expect(
      screen.getByText('Sailing distance').nextElementSibling?.textContent,
    ).not.toEqual(original),
  )
  fireEvent.click(screen.getByText('Finish route'))
  fireEvent.click(screen.getByText('Drag east'))
  expect(screen.getByText('Edit route')).toBeVisible()
})

it('shows a quiet Bay only after both alert zones report successfully', async () => {
  render(<App />)
  expect(screen.getByText('Checking alerts…')).toBeVisible()
  expect(await screen.findByText('No active alerts')).toBeVisible()
})
it('distinguishes missing Bay alerts from a quiet day', async () => {
  const normal = fetch
  vi.stubGlobal('fetch', (url: string) =>
    url.endsWith('PZZ531') ? Promise.resolve({ ok: false }) : normal(url),
  )
  render(<App />)
  expect(await screen.findByText('Alert data unavailable')).toBeVisible()
  expect(screen.queryByText('No active alerts')).toBeNull()
})
