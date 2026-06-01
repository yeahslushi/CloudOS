import React, { useEffect, useState } from 'react';
import { api } from '../utils/api';
import './WeatherApp.css';

export default function WeatherApp() {
  const [weather, setWeather] = useState(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [msg, setMsg] = useState('');

  const load = async (place = {}) => {
    try {
      setWeather(await api.getWeather(place));
      setMsg('');
    } catch (err) {
      setMsg(err.message || 'Weather unavailable');
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (query.trim().length < 2) { setResults([]); return undefined; }
    const timer = setTimeout(() => {
      api.searchWeather(query).then((res) => setResults(res.results || [])).catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const current = weather?.current || {};
  const place = weather?.place || {};

  return (
    <div className="weather-app">
      <header>
        <div>
          <h2>Weather</h2>
          <p>{place.name || 'Narre Warren'}, {place.admin1 || 'Victoria'}</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => load(place)}>Refresh</button>
      </header>

      {msg && <div className="weather-msg">{msg}</div>}

      <section className="weather-hero">
        <div>
          <strong>{Math.round(current.temperature_2m ?? 0)}°C</strong>
          <span>{current.summary || 'Weather'}</span>
        </div>
        <div className="weather-stats">
          <Fact label="Feels" value={`${Math.round(current.apparent_temperature ?? 0)}°C`} />
          <Fact label="Wind" value={`${Math.round(current.wind_speed_10m ?? 0)} km/h`} />
          <Fact label="Humidity" value={`${current.relative_humidity_2m ?? '-'}%`} />
          <Fact label="Rain" value={`${current.rain ?? 0} mm`} />
        </div>
      </section>

      <section className="weather-search">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search city or suburb..." />
        {!!results.length && (
          <div className="weather-results">
            {results.map((item) => (
              <button key={item.id} onClick={() => {
                load({
                  lat: item.latitude,
                  lon: item.longitude,
                  name: item.name,
                  timezone: item.timezone,
                });
                setQuery('');
                setResults([]);
              }}>
                <strong>{item.name}</strong>
                <span>{[item.admin1, item.country].filter(Boolean).join(', ')}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3>Forecast</h3>
        <div className="forecast-grid">
          {(weather?.daily || []).map((day) => (
            <div className="forecast-card" key={day.date}>
              <span>{new Date(day.date).toLocaleDateString([], { weekday: 'short' })}</span>
              <strong>{Math.round(day.high)}° / {Math.round(day.low)}°</strong>
              <em>{day.summary}</em>
              <small>{day.rainChance ?? 0}% rain</small>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Fact({ label, value }) {
  return <div><span>{label}</span><strong>{value}</strong></div>;
}
