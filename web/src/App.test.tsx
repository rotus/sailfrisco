import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { hour } from './sailing'

vi.mock('./BayMap', () => ({ default: () => null }))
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
  expect(await screen.findByText('0.6 mi')).toBeVisible()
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
  await waitFor(() => expect(screen.getAllByText(/Back ~ \d/)).toHaveLength(2))
  view.unmount()
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Plan a sail' }))
  expect(screen.getByLabelText('Boat')).toHaveValue('Islander 36')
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
  const slider = screen.getByLabelText('Explore sailing legs')
  const last = screen.getByText('Leg 10 · Waypoint 10').closest('button')!
  last.scrollIntoView = vi.fn()
  fireEvent.change(slider, { target: { value: '9' } })
  expect(last).toHaveAttribute('aria-pressed', 'true')
  expect(last.scrollIntoView).toHaveBeenCalledWith({
    inline: 'nearest',
    block: 'nearest',
  })
  fireEvent.click(screen.getByRole('checkbox'))
  expect(slider).toHaveAttribute('max', '19')
  expect(screen.getByText('Leg 20 · Return to harbor')).toBeVisible()
})
