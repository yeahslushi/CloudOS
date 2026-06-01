const express = require('express');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const DEFAULT_PLACE = {
  name: 'Narre Warren',
  admin1: 'Victoria',
  country: 'Australia',
  latitude: -38.0267,
  longitude: 145.3069,
  timezone: 'Australia/Melbourne',
};

const codeText = {
  0: 'Clear',
  1: 'Mostly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  80: 'Light showers',
  81: 'Showers',
  82: 'Heavy showers',
  95: 'Thunderstorm',
};

const weatherUrl = (place) => {
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: place.timezone || 'auto',
    forecast_days: '5',
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
};

router.get('/current', async (req, res) => {
  try {
    const place = {
      ...DEFAULT_PLACE,
      latitude: Number(req.query.lat || DEFAULT_PLACE.latitude),
      longitude: Number(req.query.lon || DEFAULT_PLACE.longitude),
      name: req.query.name || DEFAULT_PLACE.name,
      timezone: req.query.timezone || DEFAULT_PLACE.timezone,
    };
    const upstream = await fetch(weatherUrl(place));
    if (!upstream.ok) throw new Error(`Weather provider returned HTTP ${upstream.status}`);
    const data = await upstream.json();
    const current = data.current || {};
    res.json({
      place,
      current: {
        ...current,
        summary: codeText[current.weather_code] || 'Weather',
      },
      daily: (data.daily?.time || []).map((date, index) => ({
        date,
        code: data.daily.weather_code?.[index],
        summary: codeText[data.daily.weather_code?.[index]] || 'Weather',
        high: data.daily.temperature_2m_max?.[index],
        low: data.daily.temperature_2m_min?.[index],
        rainChance: data.daily.precipitation_probability_max?.[index],
      })),
      units: data.current_units || {},
      source: 'Open-Meteo',
    });
  } catch (err) {
    res.status(502).json({ error: err.message || 'Weather unavailable' });
  }
});

router.get('/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ results: [] });
    const params = new URLSearchParams({ name: q, count: '8', language: 'en', format: 'json' });
    const upstream = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    if (!upstream.ok) throw new Error(`Geocoder returned HTTP ${upstream.status}`);
    const data = await upstream.json();
    res.json({ results: data.results || [] });
  } catch (err) {
    res.status(502).json({ error: err.message || 'Weather search unavailable' });
  }
});

module.exports = router;
