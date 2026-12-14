import { useCallback, useEffect, useRef, useState } from 'react'

const weatherCodes = new Map([
  [0, 'helder'], [1, 'meestal helder'], [2, 'gedeeltelijk bewolkt'], [3, 'bewolkt'],
  [45, 'mistig'], [48, 'mistig'], [51, 'lichte motregen'], [53, 'motregen'], [55, 'dichte motregen'],
  [61, 'lichte regen'], [63, 'regen'], [65, 'hevige regen'], [71, 'lichte sneeuw'], [73, 'sneeuw'],
  [75, 'hevige sneeuw'], [80, 'regenbuien'], [81, 'regenbuien'], [82, 'hevige regenbuien'],
  [95, 'onweer'], [96, 'onweer met hagel'], [99, 'onweer met hagel'],
])

async function fetchWeather(locationName, signal) {
  const geocodingUrl = new URL('https://geocoding-api.open-meteo.com/v1/search')
  geocodingUrl.search = new URLSearchParams({
    name: locationName,
    count: '1',
    language: 'nl',
    format: 'json',
  })
  const geocodingResponse = await fetch(geocodingUrl, { signal })
  if (!geocodingResponse.ok) throw new Error('De plaats kon niet worden opgezocht.')
  const location = (await geocodingResponse.json()).results?.[0]
  if (!location) throw new Error('Geen plaats gevonden. Controleer de naam en probeer opnieuw.')

  const forecastUrl = new URL('https://api.open-meteo.com/v1/forecast')
  forecastUrl.search = new URLSearchParams({
    latitude: location.latitude,
    longitude: location.longitude,
    current: 'temperature_2m,precipitation,wind_speed_10m,weather_code',
    hourly: 'precipitation_probability',
    forecast_days: '1',
    timezone: 'auto',
  })
  const forecastResponse = await fetch(forecastUrl, { signal })
  if (!forecastResponse.ok) throw new Error('Het weerbericht is nu niet beschikbaar.')
  const forecast = await forecastResponse.json()
  const current = forecast.current
  const hour = forecast.hourly.time.findIndex((time) => time >= current.time.slice(0, 13))
  const rainChances = forecast.hourly.precipitation_probability.slice(Math.max(hour, 0), Math.max(hour, 0) + 3)

  return {
    location: `${location.name}${location.country ? `, ${location.country}` : ''}`,
    temperature: Math.round(current.temperature_2m),
    condition: weatherCodes.get(current.weather_code) ?? 'wisselvallig',
    rainChance: Math.max(0, ...rainChances),
    windSpeed: Math.round(current.wind_speed_10m),
    precipitation: current.precipitation,
  }
}

function getAdvice(weather) {
  if (weather.precipitation >= 0.3 || weather.rainChance >= 60 || weather.windSpeed >= 50) {
    return 'Regen of harde wind maakt het minder prettig en veilig op de motor.'
  }
  if (weather.rainChance >= 30 || weather.windSpeed >= 30 || weather.temperature < 8) {
    return 'Houd rekening met kans op regen, wind of lage temperatuur.'
  }
  return 'De omstandigheden zien er goed uit voor een rit.'
}

export function MotorWeather() {
  const [location, setLocation] = useState('Delft')
  const [weather, setWeather] = useState(null)
  const [status, setStatus] = useState('Weerbericht laden…')
  const [loading, setLoading] = useState(true)
  const requestId = useRef(0)
  const controller = useRef(null)

  const loadWeather = useCallback(async (query) => {
    controller.current?.abort()
    const activeRequest = ++requestId.current
    const currentController = new AbortController()
    controller.current = currentController
    setLoading(true)
    setStatus('Weerbericht ophalen…')
    setWeather(null)

    try {
      const result = await fetchWeather(query.trim(), currentController.signal)
      if (activeRequest === requestId.current) {
        setWeather(result)
        setStatus('Weerbericht bijgewerkt.')
      }
    } catch (error) {
      if (activeRequest === requestId.current && error.name !== 'AbortError') {
        setStatus(error.message || 'Het weerbericht kon niet worden opgehaald.')
      }
    } finally {
      if (activeRequest === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    const activeRequest = ++requestId.current
    const currentController = new AbortController()
    controller.current = currentController
    fetchWeather('Delft', currentController.signal)
      .then((result) => {
        if (activeRequest === requestId.current) {
          setWeather(result)
          setStatus('Weerbericht bijgewerkt.')
        }
      })
      .catch((error) => {
        if (activeRequest === requestId.current && error.name !== 'AbortError') {
          setStatus(error.message || 'Het weerbericht kon niet worden opgehaald.')
        }
      })
      .finally(() => {
        if (activeRequest === requestId.current) setLoading(false)
      })

    return () => {
      requestId.current += 1
      currentController.abort()
    }
  }, [])

  function submit(event) {
    event.preventDefault()
    if (!loading && location.trim()) loadWeather(location)
  }

  return (
    <section className="weather-panel" aria-labelledby="motor-weather-heading">
      <div className="weather-heading">
        <div>
          <p className="eyebrow">Weer op jouw locatie</p>
          <h3 id="motor-weather-heading">Is het motorweer?</h3>
        </div>
        <form className="weather-location-form" onSubmit={submit}>
          <label className="visually-hidden" htmlFor="motor-weather-location">Plaats of stad</label>
          <input
            id="motor-weather-location"
            name="location"
            type="search"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            placeholder="Plaats of stad"
            required
          />
          <button className="button button-secondary" type="submit" disabled={loading || !location.trim()}>
            Bekijk weer
          </button>
          <button className="button button-secondary" type="button" onClick={() => loadWeather(location)} disabled={loading || !location.trim()}>
            Vernieuwen
          </button>
        </form>
      </div>
      <p className="weather-status" role="status" aria-live="polite">{status}</p>
      {weather && (
        <div className="weather-result" aria-live="polite" aria-atomic="true">
          <p>{getAdvice(weather)}</p>
          <ul className="weather-facts">
            <li>{weather.location}: {weather.temperature} °C, {weather.condition}</li>
            <li>Regenkans komende uren: {weather.rainChance}%</li>
            <li>Wind: {weather.windSpeed} km/u</li>
          </ul>
        </div>
      )}
      <p className="weather-note">Een eenvoudige indicatie op basis van regen en wind, geen officieel veiligheidsadvies.</p>
    </section>
  )
}
