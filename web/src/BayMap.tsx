import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Map,
  Marker,
  NavigationControl,
  LngLatBounds,
  type GeoJSONSource,
  type MapMouseEvent,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import CurrentLines from './CurrentLines'
import type { Feeds, Notice } from './feeds'
import WindLines, { WindControl } from './WindLines'
import {
  crosses,
  waterPolygons,
  inPlanningArea,
  planningArea,
  distance,
  clock,
  midpoint,
  destinations,
  isHomecoming,
  harbors,
  route,
  type Plan,
  type Leg,
  type Point,
} from './sailing'

const { west, east, south, north } = planningArea
const places: [string, Point][] = [
  ['Angel Island', [-122.433, 37.86]],
  ['Alcatraz', [-122.423, 37.826]],
  ['Treasure Island', [-122.37, 37.825]],
  ['Farallon Islands', [-123.003, 37.698]],
  ['Pacific Ocean', [-122.78, 37.76]],
  ['Point Bonita', [-122.53, 37.815]],
  ['Golden Gate', [-122.478, 37.82]],
  ['Oakland', [-122.27, 37.811]],
  ['Raccoon Strait', [-122.44, 37.873]],
]
type Props = {
  inspecting: boolean
  currents: Feeds['currents']
  notices: Notice[]
  plan: Plan
  legs: Leg[]
  selected: number
  add: (point: Point) => void
  move: (index: number, point: Point) => void
  returnToStart: () => void
}
export default function BayMap({
  inspecting,
  notices,
  currents,
  plan,
  legs,
  selected,
  add,
  move,
  returnToStart,
}: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<Map>()
  const [showCurrents, setShowCurrents] = useState(false)
  const first = legs.find((l) => l.routeIndex === selected)
  // A stalled course still has a known start if we reached its previous mark.
  const forecastTime = !plan.points.length
    ? plan.depart
    : selected === 0
      ? plan.depart + harbors[plan.harbor].exit * 60000
      : (first?.start ??
        legs.filter((l) => l.routeIndex === selected - 1).at(-1)?.end)
  const stops = route(plan)
  const anchorPoint = first
    ? midpoint(stops[selected], stops[selected + 1])
    : undefined
  const lng = anchorPoint?.[0]
  const lat = anchorPoint?.[1]
  const wind = first?.wind
  const anchor = useMemo(
    () =>
      wind && lng != null && lat != null
        ? { position: [lng, lat] as Point, wind }
        : undefined,
    [wind, lng, lat],
  )
  const [outside, setOutside] = useState(false)
  const [ocean, setOcean] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let view: Map
    try {
      view = new Map({
        container: container.current!,
        center: [-122.407, 37.84],
        zoom: 11,
        maxBounds: [
          [-123.55, 36.95],
          [-121.8, 38.55],
        ],
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            outside: {
              type: 'geojson',
              data: {
                type: 'Polygon',
                coordinates: [
                  [
                    [-125, 36],
                    [-121, 36],
                    [-121, 39],
                    [-125, 39],
                    [-125, 36],
                  ],
                  [
                    [west, south],
                    [west, north],
                    [east, north],
                    [east, south],
                    [west, south],
                  ],
                ],
              },
            },
            notices: {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            bay: {
              type: 'geojson',
              data: { type: 'MultiPolygon', coordinates: waterPolygons },
            },
            legs: {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
          },
          layers: [
            {
              id: 'land',
              type: 'background',
              paint: { 'background-color': '#efeedf' },
            },
            {
              id: 'water',
              type: 'fill',
              source: 'bay',
              paint: {
                'fill-color': '#cbe6e5',
                'fill-outline-color': '#86b4b9',
              },
            },
            {
              id: 'coast',
              type: 'line',
              source: 'bay',
              paint: { 'line-color': '#93bcb8', 'line-width': 1.5 },
            },
            {
              id: 'outside',
              source: 'outside',
              type: 'fill',
              paint: { 'fill-color': '#d9e1e1' },
            },
            {
              id: 'area',
              source: 'notices',
              type: 'fill',
              filter: ['==', '$type', 'Polygon'],
              paint: { 'fill-color': '#e69019', 'fill-opacity': 0.35 },
            },
            {
              id: 'boundary',
              source: 'notices',
              type: 'line',
              paint: { 'line-color': '#b96505', 'line-width': 2 },
            },
            {
              id: 'hazard',
              source: 'notices',
              type: 'circle',
              filter: ['==', '$type', 'Point'],
              paint: { 'circle-radius': 7, 'circle-color': '#b7351a' },
            },
            {
              id: 'direct',
              type: 'line',
              source: 'legs',
              filter: ['==', 'type', 'direct'],
              paint: {
                'line-color': ['case', ['get', 'active'], '#dc6317', '#506c77'],
                'line-dasharray': [3, 3],
                'line-width': ['case', ['get', 'active'], 5, 2],
              },
            },
            {
              id: 'sail',
              type: 'line',
              source: 'legs',
              filter: ['==', 'type', 'sail'],
              paint: {
                'line-color': ['case', ['get', 'active'], '#dc6317', '#007575'],
                'line-width': ['case', ['get', 'active'], 6, 4],
              },
            },
          ],
        },
      })
    } catch {
      setFailed(true)
      return
    }
    const observer = new ResizeObserver(() => view.resize())
    observer.observe(container.current!)
    view.addControl(
      new NavigationControl({ showCompass: false }),
      'bottom-right',
    )
    view.on('load', () => {
      for (const [name, position] of places) {
        const el = document.createElement('span')
        el.className = 'place'
        el.textContent = name
        new Marker({ element: el }).setLngLat(position).addTo(view)
      }
      setMap(view)
    })
    return () => {
      observer.disconnect()
      view.remove()
    }
  }, [])
  useEffect(() => {
    if (!map) return
    function click({ lngLat, originalEvent }: MapMouseEvent) {
      // MapLibre also uses this click to open the station popup.
      const target = originalEvent.target
      if (target instanceof Element && target.closest('.tidal-vector')) return
      const index =
        target instanceof HTMLElement ? target.dataset.waypoint : undefined
      const point: Point =
        index == null
          ? [+lngLat.lng.toFixed(5), +lngLat.lat.toFixed(5)]
          : plan.points[Number(index)]
      const beyond = !inspecting && !inPlanningArea(point)
      setOutside(beyond)
      if (!beyond) add(point)
    }
    map.on('click', click)
    return () => {
      map.off('click', click)
    }
  }, [map, add, inspecting, plan.points])
  const bends = JSON.stringify(legs.filter((l) => l.turn).map((l) => l.to))
  useEffect(() => {
    if (!map) return
    const bounds = new LngLatBounds([-122.49, 37.794], [-122.32, 37.89])
    if (ocean) bounds.extend([-123.06, 37.65])
    for (const { position } of destinations) bounds.extend(position)
    for (const point of plan.points) bounds.extend(point)
    for (const turn of JSON.parse(bends)) bounds.extend(turn)
    function fit() {
      if (!map) return
      map.fitBounds(bounds, {
        padding: { left: 44, right: 44, top: 86, bottom: 60 },
        duration: 0,
      })
    }
    fit()
    map.on('resize', fit)
    return () => {
      map.off('resize', fit)
    }
  }, [map, plan.points, bends, ocean])
  // Keep focused harbor buttons mounted across route and forecast updates.
  const pins = useMemo(
    () =>
      destinations.map((harbor) => {
        const el = document.createElement('button')
        const label = document.createElement('span')
        el.append(label)
        return { harbor, el, label }
      }),
    [],
  )
  useEffect(() => {
    if (!map) return
    const markers = pins.map(({ harbor, el }) =>
      new Marker({ element: el }).setLngLat(harbor.position).addTo(map),
    )
    return () => markers.forEach((marker) => marker.remove())
  }, [map, pins])
  useEffect(() => {
    const start = harbors[plan.harbor]
    const home = isHomecoming(plan)
    for (const { harbor, el, label } of pins) {
      const isStart = harbor === start
      const visits = plan.points.flatMap((p, i) =>
        p[0] === harbor.position[0] && p[1] === harbor.position[1]
          ? [i + 1]
          : [],
      )
      el.classList.add('harbor-pin')
      el.classList.toggle('start', isStart)
      el.classList.toggle('visited', !isStart && visits.length > 0)
      label.classList.toggle('finish', isStart && home)
      if (harbor.name === 'Tiburon') el.classList.add('west')
      if (harbor.name === 'Ayala Cove') el.classList.add('east')
      if (harbor.name === 'Berkeley' || harbor.name === 'Tiburon')
        el.classList.add('above')
      if (isStart) {
        label.textContent =
          (home ? 'Start / Finish' : 'Start') + ' · ' + harbor.name
        el.title = 'Return directly to ' + harbor.name
      } else {
        label.textContent =
          (visits.length ? visits.join(', ') + ' · ' : '') + harbor.name
        el.title = 'Add ' + harbor.name
      }
      if (inspecting) el.title = 'Inspect leg near ' + harbor.name
      el.onclick = (event) => {
        event.stopPropagation()
        if (isStart) {
          if (plan.points.length) returnToStart()
        } else add(harbor.position)
      }
    }
  }, [pins, plan, returnToStart, add, inspecting])
  // Forecast refreshes should not replace a marker during a drag.
  const moveWaypoint = useRef(move)
  useEffect(() => {
    moveWaypoint.current = move
  }, [move])
  const { points, harbor, round } = plan
  useEffect(() => {
    if (!map) return
    const markers: Marker[] = []
    points.forEach((point, index) => {
      // Nearby marks are still draggable. Only the harbor itself has a fixed pin.
      if (
        destinations.some(
          ({ position }) =>
            position[0] === point[0] && position[1] === point[1],
        )
      )
        return
      const el = document.createElement('span')
      el.className = inspecting ? 'pin' : 'pin movable'
      el.textContent = String(index + 1)
      if (!inspecting) {
        el.title = 'Drag waypoint ' + (index + 1) + ' or tap to revisit'
        el.dataset.waypoint = String(index)
      }
      const marker = new Marker({ element: el, draggable: !inspecting })
        .setLngLat(point)
        .addTo(map)
      marker.on('dragend', () => {
        const { lng, lat } = marker.getLngLat()
        const next: Point = [+lng.toFixed(5), +lat.toFixed(5)]
        const start = harbors[harbor].position
        const before = points[index - 1] ?? start
        const after = points[index + 1] ?? (round ? start : undefined)
        const beyond = !inPlanningArea(next)
        setOutside(beyond)
        if (
          beyond ||
          distance(before, next) <= 0.02 ||
          (after && distance(next, after) <= 0.02)
        ) {
          marker.setLngLat(point)
          return
        }
        moveWaypoint.current(index, next)
      })
      markers.push(marker)
    })
    return () => markers.forEach((marker) => marker.remove())
  }, [map, points, harbor, round, inspecting])
  useEffect(() => {
    if (!map) return
    map
      .getSource<GeoJSONSource>('notices')
      ?.setData({ type: 'FeatureCollection', features: notices })
    const markers: Marker[] = []
    function pin(point: Point, label: string, style: string) {
      const el = document.createElement('span')
      el.className = 'pin ' + style
      el.textContent = label
      markers.push(new Marker({ element: el }).setLngLat(point).addTo(map!))
    }
    const activeCourses = legs.filter((l) => l.routeIndex === selected)
    legs.forEach((l) => {
      const active = l.routeIndex === selected
      if (l.turn) {
        const prominent =
          active && l === activeCourses.find((course) => course.turn)
        pin(
          l.to,
          prominent ? l.turn + ' · ' + clock(l.end) : '',
          'turn ' + l.turn + ' ' + (prominent ? 'active-turn' : 'bend'),
        )
      }
      if (
        active &&
        l.nm > 0.3 &&
        (activeCourses.length <= 3 || l === activeCourses[0])
      ) {
        const el = document.createElement('span')
        el.className = 'course-arrow'
        const pointer = document.createElement('span')
        pointer.textContent = '➤'
        pointer.style.transform = 'rotate(' + (l.heading - 90) + 'deg)'
        el.append(pointer)
        markers.push(
          new Marker({ element: el, rotationAlignment: 'map' })
            .setLngLat(midpoint(l.from, l.to))
            .addTo(map),
        )
      }
    })
    const source = map.getSource<GeoJSONSource>('legs')
    const points = route(plan)
    const paths = [
      ...points.slice(1).map((to, i) => ({
        type: 'direct',
        points: [points[i], to],
        active: selected === i && !legs.some((l) => l.routeIndex === i),
      })),
      ...legs.map((l) => ({
        type: 'sail',
        points: [l.from, l.to],
        active: l.routeIndex === selected,
      })),
    ]
    source?.setData({
      type: 'FeatureCollection',
      features: paths
        .sort((a, b) => Number(a.active) - Number(b.active))
        .filter(
          (p) => p.type !== 'direct' || !crosses(p.points[0], p.points[1]),
        )
        .map(({ points, ...properties }) => ({
          type: 'Feature',
          properties,
          geometry: { type: 'LineString', coordinates: points },
        })),
    })
    return () => markers.forEach((m) => m.remove())
  }, [map, plan, legs, selected, notices])
  return (
    <div className={inspecting ? 'map inspecting' : 'map'}>
      <div ref={container} className="canvas" />
      {map && (
        <div className="map-layers">
          <WindControl
            key={inspecting ? 'inspect' : 'plot'}
            initial={inspecting}
          >
            {forecastTime == null ? (
              <span>Leg time unavailable</span>
            ) : (
              <WindLines map={map} depart={forecastTime} anchor={anchor} />
            )}
          </WindControl>
          <div className="wind-control">
            <button
              aria-pressed={showCurrents}
              onClick={() => setShowCurrents(!showCurrents)}
            >
              Current
            </button>
            {showCurrents &&
              (forecastTime == null ? (
                <span>Leg time unavailable</span>
              ) : (
                <CurrentLines
                  map={map}
                  currents={currents}
                  time={forecastTime}
                />
              ))}
          </div>
        </div>
      )}
      {map && (
        <button
          className="extent"
          onClick={() => {
            setOcean(!ocean)
            setOutside(false)
          }}
        >
          {ocean ? 'Fit route' : 'Show Pacific'}
        </button>
      )}
      {outside && (
        <div className="extent-notice" role="status">
          Outside planning area · 123.15° W to 122.2° W, 37.45° N to 38.1° N
        </div>
      )}
      {failed && (
        <p>Map needs WebGL. Use the harbor shortcuts to plot a trip.</p>
      )}
      <div className="mapkey">
        NWS marine zones · Approximate shoreline · Planning only
      </div>
    </div>
  )
}
