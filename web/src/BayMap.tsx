import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Map,
  Marker,
  NavigationControl,
  LngLatBounds,
  type GeoJSONSource,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { Notice } from './feeds'
import bay from './bay.json'
import WindLines from './WindLines'
import {
  distance,
  destinations,
  isHomecoming,
  stopName,
  harbors,
  route,
  type Plan,
  type Leg,
  type Point,
} from './sailing'

const places: [string, Point][] = [
  ['Angel Island', [-122.433, 37.86]],
  ['Alcatraz', [-122.423, 37.826]],
  ['Treasure Island', [-122.37, 37.825]],
  ['Golden Gate', [-122.478, 37.82]],
  ['Oakland', [-122.27, 37.811]],
  ['Raccoon Strait', [-122.44, 37.873]],
]
type Props = {
  notices: Notice[]
  plan: Plan
  legs: Leg[]
  selected: number
  add: (point: Point) => void
  returnToStart: () => void
}
export default function BayMap({
  notices,
  plan,
  legs,
  selected,
  add,
  returnToStart,
}: Props) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<Map>()
  const [showWind, setShowWind] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let view: Map
    try {
      view = new Map({
        container: container.current!,
        center: [-122.407, 37.84],
        zoom: 11,
        maxBounds: [
          [-122.59, 37.68],
          [-122.2, 38.04],
        ],
        attributionControl: false,
        style: {
          version: 8,
          sources: {
            notices: {
              type: 'geojson',
              data: { type: 'FeatureCollection', features: [] },
            },
            bay: {
              type: 'geojson',
              data: { type: 'MultiPolygon', coordinates: bay },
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
                'line-color': [
                  'case',
                  ['get', 'land'],
                  '#b7351a',
                  ['get', 'active'],
                  '#dc6317',
                  '#007575',
                ],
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
    function click({ lngLat }: { lngLat: { lng: number; lat: number } }) {
      add([+lngLat.lng.toFixed(5), +lngLat.lat.toFixed(5)])
    }
    map.on('click', click)
    return () => {
      map.off('click', click)
    }
  }, [map, add])
  useEffect(() => {
    if (!map) return
    const bounds = new LngLatBounds([-122.49, 37.794], [-122.32, 37.89])
    for (const { position } of destinations) bounds.extend(position)
    for (const point of route(plan)) bounds.extend(point)
    map.fitBounds(bounds, {
      padding: { left: 75, right: 75, top: 68, bottom: 78 },
      duration: 0,
    })
  }, [map, plan.harbor, plan.points]) // eslint-disable-line react-hooks/exhaustive-deps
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
        distance(p, harbor.position) < 0.01 ? [i + 1] : [],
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
      el.onclick = (event) => {
        event.stopPropagation()
        if (isStart) {
          if (plan.points.length) returnToStart()
        } else add(harbor.position)
      }
    }
  }, [pins, plan, returnToStart, add])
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
    plan.points.forEach((point, i) => {
      if (!stopName(point)) pin(point, String(i + 1), '')
    })
    legs.forEach((l) => {
      if (l.turn) pin(l.to, l.turn, 'turn')
    })
    const source = map.getSource<GeoJSONSource>('legs')
    const points = route(plan)
    const paths = [
      ...points.slice(1).map((to, i) => ({
        type: 'direct',
        points: [points[i], to],
        land: false,
        active: selected === i && !legs.some((l) => l.routeIndex === i),
      })),
      ...legs.map((l) => ({
        type: 'sail',
        points: [l.from, l.to],
        land: l.land,
        active: l.routeIndex === selected,
      })),
    ]
    source?.setData({
      type: 'FeatureCollection',
      features: paths
        .filter((p) => p.points.length >= 2)
        .map(({ points, ...properties }) => ({
          type: 'Feature',
          properties,
          geometry: { type: 'LineString', coordinates: points },
        })),
    })
    return () => markers.forEach((m) => m.remove())
  }, [map, plan, legs, selected, notices])
  return (
    <div className="map">
      <div ref={container} className="canvas" />
      {map && (
        <div className="wind-control">
          <button
            aria-pressed={showWind}
            onClick={() => setShowWind(!showWind)}
          >
            Wind lines
          </button>
          {showWind && <WindLines map={map} depart={plan.depart} />}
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
