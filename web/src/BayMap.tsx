import { useEffect, useRef, useState } from 'react'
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
import {
  distance,
  harbors,
  route,
  type Plan,
  type Leg,
  type Point,
} from './sailing'

const places: [string, Point][] = [
  ['San Francisco', [-122.435, 37.79]],
  ['Sausalito', [-122.497, 37.857]],
  ['Angel Island', [-122.433, 37.86]],
  ['Alcatraz', [-122.423, 37.826]],
  ['Berkeley', [-122.29, 37.865]],
  ['Alameda', [-122.287, 37.775]],
  ['Treasure Island', [-122.37, 37.825]],
  ['Richmond', [-122.34, 37.922]],
  ['Golden Gate', [-122.478, 37.82]],
  ['Tiburon', [-122.464, 37.89]],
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
    for (const point of route(plan)) bounds.extend(point)
    map.fitBounds(bounds, {
      padding: { left: 75, right: 75, top: 35, bottom: 35 },
      duration: 0,
    })
  }, [map, plan.harbor, plan.points]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!map) return
    map
      .getSource<GeoJSONSource>('notices')
      ?.setData({ type: 'FeatureCollection', features: notices })
    const markers: Marker[] = []
    function pin(point: Point, label: string, style: string) {
      const isStart = style.startsWith('start')
      const el = document.createElement(isStart ? 'button' : 'span')
      if (isStart) {
        el.title = 'Return directly to start'
        el.onclick = (event) => {
          event.stopPropagation()
          if (plan.points.length && !home) returnToStart()
        }
      }
      el.className = 'pin ' + style
      el.textContent = label
      markers.push(new Marker({ element: el }).setLngLat(point).addTo(map!))
    }
    const start = harbors[plan.harbor].position
    const last = plan.points.at(-1)
    const home = last && (plan.round || distance(last, start) < 0.01)
    pin(
      start,
      home ? 'Start / Finish' : 'Start',
      home ? 'start finish' : 'start',
    )
    plan.points.forEach((point, i) => {
      if (distance(point, start) < 0.01) return
      const finish = !home && i === plan.points.length - 1
      pin(point, finish ? 'Finish' : String(i + 1), finish ? 'finish' : '')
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
  }, [map, plan, legs, selected, notices, returnToStart])
  return (
    <div className="map">
      <div ref={container} className="canvas" />
      {failed && (
        <p>Map needs WebGL. Use the harbor shortcuts to plot a trip.</p>
      )}
      <div className="mapkey">
        NWS marine zones · Approximate shoreline · Planning only
      </div>
    </div>
  )
}
