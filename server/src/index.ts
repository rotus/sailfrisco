import express from 'express'
import axios from 'axios'
import { LRUCache } from 'lru-cache'
import { z } from 'zod'

const app = express()
const cache = new LRUCache<string, { updated: number; data: unknown }>({
  max: 300,
})
const pending = new Map<string, Promise<unknown>>()
const minute = 60_000
const api = axios.create({
  timeout: 10000,
  headers: { 'User-Agent': 'SailFrisco (https://github.com/rotus/sailfrisco)' },
})
const station = z.enum(['9414290', '9414750', '9414806', '9414816', '9414849'])
const bins = {
  SFB1203: 18,
  SFB1204: 18,
  SFB1210: 13,
  SFB1212: 9,
  SFB1213: 12,
  SFB1218: 1,
  SFB1201: 26,
  SFB1202: 17,
  SFB1220: 13,
  SFB1309: 11,
  SFB1310: 9,
  SFB1312: 16,
  SFB1314: 9,
  SFB1316: 9,
  SFB1318: 9,
}
const date = (offset: number) =>
  new Date(Date.now() + offset * 86400000)
    .toISOString()
    .slice(0, 10)
    .replaceAll('-', '')

async function noaa(params: Record<string, string | number>) {
  const { data } = await api.get(
    'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter',
    {
      params: {
        application: 'sailfrisco',
        format: 'json',
        units: 'english',
        time_zone: 'gmt',
        ...params,
      },
    },
  )
  if (data.error) throw Error('NOAA data unavailable')
  return data
}

function feed(
  name: string,
  minutes: number,
  load: (id: string) => Promise<unknown>,
) {
  app.get('/api/' + name + '/:id', async (req, res) => {
    const id = req.params.id!
    const key = name + '/' + id
    const saved = cache.get(key)
    if (saved && Date.now() - saved.updated < minutes * minute)
      return res.json(saved)
    try {
      if (!pending.has(key)) {
        pending.set(
          key,
          load(id)
            .then((data) => {
              if (data == null || (Array.isArray(data) && !data.length))
                throw Error('No data')
              const result = { updated: Date.now(), data }
              cache.set(key, result)
              return result
            })
            .finally(() => pending.delete(key)),
        )
      }
      res.json(await pending.get(key))
    } catch (error) {
      if (error instanceof z.ZodError) return res.sendStatus(400)
      if (saved && Date.now() - saved.updated < 6 * 3600000)
        return res.json({ ...saved, stale: true })
      res.status(503).json({ error: 'Feed unavailable' })
    }
  })
}

feed('weather', 30, async (id) => {
  const [latitude, longitude] = z
    .tuple([
      z.coerce.number().min(37.45).max(38.1),
      z.coerce.number().min(-123.15).max(-122.2),
    ])
    .parse(id.split(','))
  const { data } = await api.get('https://api.open-meteo.com/v1/forecast', {
    params: {
      latitude,
      longitude,
      wind_speed_unit: 'kn',
      temperature_unit: 'fahrenheit',
      timeformat: 'unixtime',
      timezone: 'America/Los_Angeles',
      forecast_days: 7,
      daily: 'sunrise,sunset',
      hourly:
        'wind_speed_10m,wind_gusts_10m,wind_direction_10m,temperature_2m,relative_humidity_2m,pressure_msl,visibility,weather_code',
    },
  })
  const h = data.hourly
  return h.time.map((time: number, i: number) => {
    const day = data.daily.time.findLastIndex((start: number) => start <= time)
    const sunrise = data.daily.sunrise?.[day]
    const sunset = data.daily.sunset?.[day]
    return {
      time: time * 1000,
      wind: h.wind_speed_10m[i],
      gust: h.wind_gusts_10m[i],
      direction: h.wind_direction_10m[i],
      temp: h.temperature_2m[i],
      humidity: h.relative_humidity_2m[i],
      pressure: h.pressure_msl[i],
      visibility: h.visibility[i] == null ? null : h.visibility[i] / 1609.344,
      code: h.weather_code[i],
      sunrise: sunrise == null ? null : sunrise * 1000,
      sunset: sunset == null ? null : sunset * 1000,
    }
  })
})
feed('levels', 360, async (id) => {
  const site = z.enum(['9414290', '9414750', '9414816']).parse(id)
  const data = await noaa({
    product: 'predictions',
    station: site,
    interval: '6',
    datum: 'MLLW',
    begin_date: date(-1),
    end_date: date(6),
  })
  return data.predictions.map((p: { t: string; v: string }) => ({
    time: Date.parse(p.t + 'Z'),
    height: Number(p.v),
  }))
})

type Notice = {
  id: number
  geometry: { coordinates: unknown }
  properties: {
    TITLE: string
    DESCRIPTION: string
    BEGIN_DATE: number
    END_DATE: number
  }
}
function inRegion(coords: unknown): boolean {
  if (!Array.isArray(coords)) return false
  if (typeof coords[0] === 'number')
    return (
      coords[0] >= -123.15 &&
      coords[0] <= -122.2 &&
      coords[1] >= 37.45 &&
      coords[1] <= 38.1
    )
  return coords.some(inRegion)
}
feed('notices', 60, async (id) => {
  z.literal('bay').parse(id)
  const files = [
    'hazNav_1',
    'hazNavPoly_1',
    'hazNavLine_1',
    'marCon_1',
    'marConLine_1',
    'marConPoly_1',
    'marConPoly_2',
    'safeZonePoly_1',
  ]
  const results = await Promise.allSettled(
    files.map(async (file) => {
      const { data } = await api.get<{ features: Notice[] }>(
        'https://navcen.uscg.gov/sites/default/files/msi/' + file + '.geojson',
      )
      return data.features
        .filter((n) => inRegion(n.geometry?.coordinates))
        .map(({ geometry, properties: p }) => ({
          type: 'Feature',
          geometry,
          properties: {
            title: p.TITLE,
            description: p.DESCRIPTION,
            begin: p.BEGIN_DATE,
            end: p.END_DATE,
          },
        }))
    }),
  )
  const items = results.flatMap((r) =>
    r.status === 'fulfilled' ? r.value : [],
  )
  const partial = results.some((r) => r.status === 'rejected')
  if (results.every((r) => r.status === 'rejected'))
    throw Error('Notices unavailable')
  return {
    partial,
    features: [
      ...new Map(items.map((item) => [JSON.stringify(item), item])).values(),
    ],
  }
})

feed('wind', 6, async (id) => {
  const data = await noaa({
    product: 'wind',
    station: station.parse(id),
    date: 'latest',
  })
  const point = data.data[0]
  return {
    name: data.metadata.name,
    time: Date.parse(point.t + 'Z'),
    wind: parseFloat(point.s),
    gust: parseFloat(point.g),
    direction: parseFloat(point.d),
  }
})
feed('tides', 360, async (id) => {
  const data = await noaa({
    product: 'predictions',
    station: station.parse(id),
    interval: 'hilo',
    datum: 'MLLW',
    begin_date: date(-1),
    end_date: date(6),
  })
  return data.predictions.map((p: { t: string; v: string; type: string }) => ({
    time: Date.parse(p.t + 'Z'),
    height: Number(p.v),
    high: p.type === 'H',
  }))
})
feed('current', 360, async (id) => {
  const site = z
    .custom<
      keyof typeof bins
    >((value) => typeof value === 'string' && Object.hasOwn(bins, value))
    .parse(id)
  const data = await noaa({
    product: 'currents_predictions',
    station: site,
    bin: bins[site],
    interval: '30',
    begin_date: date(-1),
    end_date: date(6),
  })
  return data.current_predictions.cp.map(
    (p: {
      Time: string
      Velocity_Major: number
      Depth: string
      meanFloodDir: number | null
      meanEbbDir: number | null
    }) => ({
      time: Date.parse(p.Time + 'Z'),
      speed: p.Velocity_Major,
      depth: Number(p.Depth),
      direction: p.Velocity_Major >= 0 ? p.meanFloodDir : p.meanEbbDir,
    }),
  )
})
feed('alerts', 5, async (id) => {
  const zone = z
    .enum(['PZZ530', 'PZZ531', 'PZZ540', 'PZZ545', 'PZZ571'])
    .parse(id)
  const { data } = await api.get('https://api.weather.gov/alerts/active', {
    params: { zone },
  })
  return {
    alerts: data.features.map(
      (item: {
        properties: { headline: string; description: string; expires: string }
      }) => item.properties,
    ),
  }
})

app.get('/health', (_req, res) =>
  res.json({ ok: true, service: 'sailfrisco-server' }),
)
app.listen(Number(process.env.PORT) || 5174)
