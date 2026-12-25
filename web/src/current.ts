import { at, compass, flow, hour, sites, type Current } from './sailing'

export function currentSamples(
  currents: Record<string, Current[]>,
  time: number,
) {
  return sites.flatMap((site) => {
    const reading = at(currents[site.id] ?? [], time, hour / 2)
    if (!reading) return []
    const speed = Math.abs(reading.speed)
    const slack = speed < 0.05
    const direction = slack ? null : reading.direction
    const state = slack ? 'slack' : reading.speed > 0 ? 'flood' : 'ebb'
    const label =
      flow(reading) +
      (slack ? '' : ' kt') +
      (direction == null ? '' : ' toward ' + compass(direction))
    return [{ site, speed, state, direction, label, depth: reading.depth }]
  })
}
