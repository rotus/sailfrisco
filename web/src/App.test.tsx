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
