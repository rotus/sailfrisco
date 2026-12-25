import { useEffect, useMemo } from 'react'
import { Marker, Popup, type Map } from 'maplibre-gl'
import { clock, sites, type Current } from './sailing'
import { currentSamples } from './current'

export default function CurrentLines({
  map,
  currents,
  time,
}: {
  map: Map
  currents: Record<string, Current[]>
  time: number
}) {
  const samples = useMemo(
    () => currentSamples(currents, time),
    [currents, time],
  )
  useEffect(() => {
    // Keep the vectors local. Adjacent channels can have opposite flows.
    const markers = samples.map(
      ({ site, speed, state, direction, label, depth }) => {
        const el = document.createElement('div')
        el.className = 'tidal-vector ' + state
        el.title = site.name + ' · ' + label + ' · ' + depth + ' ft depth'
        el.setAttribute('aria-label', el.title)
        el.setAttribute('role', 'button')
        const line = document.createElement('i')
        if (direction != null) {
          line.className = 'flow-line'
          line.style.height = Math.min(52, 20 + speed * 8) + 'px'
          line.style.animationDuration = Math.max(0.25, 1.2 / speed) + 's'
        }
        el.append(line)
        const value = document.createElement('span')
        value.textContent = state === 'slack' ? 'Slack' : speed.toFixed(1)
        el.append(value)
        const marker = new Marker({
          element: el,
          rotationAlignment: 'map',
          rotation: direction ?? 0,
        })
          .setPopup(new Popup({ offset: 16 }).setText(el.title))
          .setLngLat(site.position)
          .addTo(map)
        return { marker, value, direction, site }
      },
    )
    function alignLabels() {
      for (const { value, direction, site } of markers) {
        value.style.transform =
          'rotate(' +
          (map.getBearing() - (direction ?? 0)) +
          'deg) translateY(15px)'
        value.hidden = map.getZoom() < 11 && site.id !== 'SFB1203'
      }
    }
    alignLabels()
    map.on('move', alignLabels)
    return () => {
      map.off('move', alignLabels)
      markers.forEach(({ marker }) => marker.remove())
    }
  }, [map, samples])
  return (
    <span role="status">
      {!samples.length ? (
        'Currents unavailable'
      ) : (
        <>
          NOAA {clock(time)} · <b className="flood">Flood</b> /{' '}
          <b className="ebb">Ebb</b> · kt
          {samples.length < sites.length && ' · Partial'}
        </>
      )}
    </span>
  )
}
