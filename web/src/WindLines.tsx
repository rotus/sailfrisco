import { useEffect, useMemo, useState } from 'react'
import type { Map } from 'maplibre-gl'
import {
  clock,
  grid,
  waterPolygons,
  inPlanningArea,
  type Wind,
  type Point,
} from './sailing'
import { windAt, windSites, windSamples } from './wind'

type Forecast = Record<string, Wind[]>
async function loadWind(signal: AbortSignal, update: (data: Forecast) => void) {
  const weather: Forecast = {}
  // Paint available cells even when a slower upstream request is still pending.
  const preview = setTimeout(() => {
    if (!signal.aborted && Object.keys(weather).length) update({ ...weather })
  }, 1500)
  await Promise.allSettled(
    windSites.map(async (position) => {
      const key = grid(position)
      const response = await fetch('/api/weather/' + key, { signal })
      if (!response.ok) return
      const result = await response.json()
      if (!result.stale && Array.isArray(result.data))
        weather[key] = result.data
    }),
  )
  clearTimeout(preview)
  return weather
}

export default function WindLines({
  map,
  depart,
  anchor,
}: {
  map: Map
  anchor?: { position: Point; wind: Wind }
  depart: number
}) {
  const [weather, setWeather] = useState<Forecast>()
  useEffect(() => {
    const controller = new AbortController()
    async function refresh() {
      const next = await loadWind(controller.signal, setWeather)
      if (!controller.signal.aborted) setWeather(next)
    }
    refresh()
    const timer = setInterval(refresh, 5 * 60_000)
    return () => {
      clearInterval(timer)
      controller.abort()
    }
  }, [])
  const samples = useMemo(
    () => windSamples(weather ?? {}, depart, anchor),
    [weather, depart, anchor],
  )
  useEffect(() => {
    if (!samples.length) return
    const canvas = document.createElement('canvas')
    canvas.className = 'wind-lines'
    const context = canvas.getContext('2d')
    if (!context) return
    map.getCanvasContainer().append(canvas)
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    function pause() {
      cancelAnimationFrame(frame)
      canvas.hidden = true
    }
    function drawField() {
      pause()
      const { clientWidth: width, clientHeight: height } = map.getCanvas()
      const scale = Math.min(window.devicePixelRatio, 2)
      canvas.width = width * scale
      canvas.height = height * scale
      canvas.hidden = false
      const ctx = context!
      ctx.scale(scale, scale)
      ctx.strokeStyle = '#146390'
      ctx.lineWidth = 1.6
      ctx.lineCap = 'round'
      // Clip strokes to the same marine-zone outlines as the basemap.
      const water = new Path2D()
      for (const polygon of waterPolygons) {
        for (const ring of polygon) {
          ring.forEach(([lng, lat], i) => {
            const p = map.project([lng, lat])
            if (i === 0) water.moveTo(p.x, p.y)
            else water.lineTo(p.x, p.y)
          })
          water.closePath()
        }
      }
      ctx.clip(water, 'evenodd')
      type Line = {
        x: number
        y: number
        dx: number
        dy: number
        speed: number
        phase: number
      }
      const lines: Line[] = []
      for (let row = 0; row < height; row += 32) {
        for (let col = 0; col < width; col += 38) {
          const x = col + Math.random() * 30,
            y = row + Math.random() * 26
          const { lng, lat } = map.unproject([x, y])
          if (!inPlanningArea([lng, lat])) continue
          const wind = windAt([lng, lat], samples)
          if (!wind) continue
          const speed = Math.hypot(wind.east, wind.north)
          if (speed < 0.3) continue
          const end = map.project([
            lng + (wind.east * 0.0001) / Math.cos((lat * Math.PI) / 180),
            lat + wind.north * 0.0001,
          ])
          const angle = Math.atan2(end.y - y, end.x - x)
          lines.push({
            x,
            y,
            dx: Math.cos(angle),
            dy: Math.sin(angle),
            speed,
            phase: Math.random(),
          })
        }
      }
      function paint(time: number) {
        ctx.clearRect(0, 0, width, height)
        for (const { x, y, dx, dy, speed, phase } of lines) {
          const progress = motion.matches
            ? 0.5
            : (phase + (time * (speed + 2)) / 22000) % 1
          const length = Math.min(28, 10 + speed)
          const shift = (progress - 0.5) * 52 + length / 2
          const tipX = x + dx * shift,
            tipY = y + dy * shift
          ctx.globalAlpha = 0.62 * Math.sin(Math.PI * progress)
          ctx.beginPath()
          ctx.moveTo(tipX - length * dx, tipY - length * dy)
          ctx.lineTo(tipX, tipY)
          ctx.lineTo(tipX - 5 * dx - 3 * dy, tipY - 5 * dy + 3 * dx)
          ctx.moveTo(tipX, tipY)
          ctx.lineTo(tipX - 5 * dx + 3 * dy, tipY - 5 * dy - 3 * dx)
          ctx.stroke()
        }
        if (!motion.matches) frame = requestAnimationFrame(paint)
      }
      paint(performance.now())
    }
    drawField()
    map.on('movestart', pause)
    map.on('moveend', drawField)
    map.on('resize', drawField)
    motion.addEventListener('change', drawField)
    return () => {
      pause()
      map.off('movestart', pause)
      map.off('moveend', drawField)
      map.off('resize', drawField)
      motion.removeEventListener('change', drawField)
      canvas.remove()
    }
  }, [map, samples])
  const speeds = samples.map((s) => s.speed)
  return (
    <span role="status">
      {!weather ? (
        'Loading…'
      ) : !samples.length ? (
        'Unavailable'
      ) : (
        <>
          Forecast {clock(depart)} · {Math.round(Math.min(...speeds))}–
          {Math.round(Math.max(...speeds))} kt
          {windSamples(weather, depart).length < windSites.length
            ? ' · Partial'
            : ''}
        </>
      )}
    </span>
  )
}

export function WindControl({
  initial,
  children,
}: {
  initial: boolean
  children: React.ReactNode
}) {
  const [shown, setShown] = useState(initial)
  return (
    <div className="wind-control">
      <button aria-pressed={shown} onClick={() => setShown(!shown)}>
        Wind lines
      </button>
      {shown && children}
    </div>
  )
}
