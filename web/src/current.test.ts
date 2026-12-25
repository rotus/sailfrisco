import { expect, it } from 'vitest'
import { currentSamples } from './current'
import { hour } from './sailing'

it('uses NOAA flow bearings directly and suppresses arrows for slack and unknown bearings', () => {
  const readings = {
    SFB1203: [
      { time: 0, speed: -2.4, direction: 257, depth: 30 },
      { time: hour / 2, speed: 0.01, direction: 78, depth: 30 },
      { time: hour, speed: 1.8, direction: 78, depth: 30 },
    ],
    SFB1212: [{ time: 0, speed: -1.7, direction: null, depth: 19 }],
  }
  const [gate, strait] = currentSamples(readings, hour / 2 - 1)
  expect(gate).toMatchObject({ direction: 257, state: 'ebb', speed: 2.4 })
  expect(strait).toMatchObject({ direction: null, state: 'ebb' })
  expect(currentSamples(readings, hour / 2)[0]).toMatchObject({
    direction: null,
    state: 'slack',
  })
  expect(currentSamples(readings, hour)[0]).toMatchObject({
    direction: 78,
    state: 'flood',
  })
  expect(currentSamples(readings, 2 * hour)).toEqual([])
})
