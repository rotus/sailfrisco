import { it, expect } from 'vitest'
import { grid, hour, midpoint } from './sailing'
import { windAt, windSamples, windSites } from './wind'

it('moves a westerly east and uses the selected departure forecast', () => {
  const point = windSites[0]
  const weather = {
    [grid(point)]: [
      { time: 0, wind: 10, direction: 270, gust: null },
      { time: hour, wind: 14, direction: 0, gust: null },
    ],
  }
  expect(windAt(point, windSamples(weather, 0))?.east).toBeCloseTo(10)
  expect(windAt(point, windSamples(weather, hour))?.north).toBeCloseTo(-14)
  expect(windSamples(weather, 2 * hour)).toHaveLength(0)
})
it('blends winds across north and leaves distant gaps empty', () => {
  const [a, b] = windSites
  const samples = windSamples(
    {
      [grid(a)]: [{ time: 0, wind: 10, direction: 355, gust: null }],
      [grid(b)]: [{ time: 0, wind: 10, direction: 5, gust: null }],
    },
    0,
  )
  expect(windAt(midpoint(a, b), samples)?.north).toBeLessThan(-9)
  expect(windAt([-122.3, 37.97], samples)).toBeUndefined()
})

it('anchors the field to the selected leg forecast even within the same hour', () => {
  const position = windSites[0]
  const weather = {
    [grid(position)]: [{ time: 0, wind: 10, direction: 270, gust: null }],
  }
  const samples = windSamples(weather, 0, {
    position,
    wind: { time: 0, wind: 17, direction: 90, gust: 22 },
  })
  expect(windAt(position, samples)?.east).toBeCloseTo(-17)
})
