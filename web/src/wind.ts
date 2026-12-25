import { at, distance, grid, type Point, type Wind } from './sailing'

// Central Bay and the offshore corridor to the Farallones.
export const windSites: Point[] = [
  [-122.48, 37.82],
  [-122.42, 37.81],
  [-122.36, 37.8],
  [-122.47, 37.85],
  [-122.4, 37.84],
  [-122.33, 37.84],
  [-122.45, 37.88],
  [-122.39, 37.89],
  [-122.34, 37.88],
  [-122.56, 37.8],
  [-122.66, 37.78],
  [-122.76, 37.76],
  [-122.86, 37.74],
  [-122.96, 37.71],
  [-123.06, 37.7],
]

export function windSamples(
  weather: Record<string, Wind[]>,
  depart: number,
  anchor?: { position: Point; wind: Wind },
) {
  const sites = anchor
    ? [
        ...windSites.filter((p) => grid(p) !== grid(anchor.position)),
        anchor.position,
      ]
    : windSites
  return sites.flatMap((position) => {
    const sample =
      anchor && position === anchor.position
        ? anchor.wind
        : at(weather[grid(position)] ?? [], depart)
    if (sample?.wind == null || sample.direction == null) return []
    // Meteorological bearings describe where wind comes from.
    const radians = (sample.direction * Math.PI) / 180
    return [
      {
        position,
        speed: sample.wind,
        east: -sample.wind * Math.sin(radians),
        north: -sample.wind * Math.cos(radians),
      },
    ]
  })
}

export function windAt(point: Point, samples: ReturnType<typeof windSamples>) {
  let east = 0,
    north = 0,
    total = 0
  for (const sample of samples) {
    const nm = distance(point, sample.position)
    if (nm >= 4) continue
    const weight = (1 / Math.max(0.01, nm) - 1 / 4) ** 2
    east += weight * sample.east
    north += weight * sample.north
    total += weight
  }
  if (!total) return
  return { east: east / total, north: north / total }
}
