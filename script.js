(function () {
  // Open-Meteo is used here because it's free and needs no API key —
  // good for a demo/learning project. Two endpoints are involved:
  // 1. Geocoding API  -> turns a city name into latitude/longitude
  // 2. Forecast API   -> returns weather for those coordinates
  const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
  const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

  // WMO weather codes -> human readable text.
  // The forecast API only returns a numeric code, so this map is
  // what turns "61" into "Slight rain" for the UI.
  const WEATHER_CODES = {
    0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
    45: 'Fog', 48: 'Depositing rime fog',
    51: 'Light drizzle', 53: 'Moderate drizzle', 55: 'Dense drizzle',
    61: 'Slight rain', 63: 'Moderate rain', 65: 'Heavy rain',
    71: 'Slight snow', 73: 'Moderate snow', 75: 'Heavy snow',
    80: 'Slight rain showers', 81: 'Moderate rain showers', 82: 'Violent rain showers',
    95: 'Thunderstorm', 96: 'Thunderstorm with hail', 99: 'Severe thunderstorm with hail'
  };

  const searchForm = document.getElementById('searchForm');
  const cityInput = document.getElementById('cityInput');
  const searchBtn = document.getElementById('searchBtn');
  const statusArea = document.getElementById('statusArea');
  const weatherCard = document.getElementById('weatherCard');

  function setStatus(message, type) {
    statusArea.textContent = message || '';
    statusArea.className = type ? `status-${type}` : '';
  }

  function setLoading(isLoading) {
    searchBtn.disabled = isLoading;
    searchBtn.textContent = isLoading ? 'Searching...' : 'Search';
  }

  // Step 1: turn a city name into coordinates.
  async function geocodeCity(cityName) {
    const url = `${GEOCODE_URL}?name=${encodeURIComponent(cityName)}&count=1&language=en&format=json`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Geocoding request failed (status ${response.status})`);
    }

    const data = await response.json();

    // The API returns { results: [...] } only when matches exist —
    // no "results" key at all means the city wasn't found.
    if (!data.results || data.results.length === 0) {
      throw new Error(`No location found for "${cityName}". Check the spelling and try again.`);
    }

    const place = data.results[0];
    return {
      name: place.name,
      country: place.country,
      latitude: place.latitude,
      longitude: place.longitude
    };
  }

  // Step 2: fetch current weather + a 5 day forecast for those coordinates.
  async function fetchWeather(latitude, longitude) {
    const params = new URLSearchParams({
      latitude,
      longitude,
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,surface_pressure,weather_code',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min',
      timezone: 'auto',
      forecast_days: 5
    });

    const response = await fetch(`${FORECAST_URL}?${params}`);

    if (!response.ok) {
      throw new Error(`Weather request failed (status ${response.status})`);
    }

    return response.json();
  }

  function renderWeather(location, weatherData) {
    // weatherData.current and weatherData.daily are nested objects —
    // this is the "complex nested JSON" the dashboard has to unpack.
    const current = weatherData.current;
    const daily = weatherData.daily;

    document.getElementById('cityName').textContent = `${location.name}, ${location.country}`;
    document.getElementById('dateTime').textContent = new Date(current.time).toLocaleString();

    document.getElementById('temperature').textContent = `${Math.round(current.temperature_2m)}°C`;
    document.getElementById('weatherDesc').textContent = WEATHER_CODES[current.weather_code] || 'Unknown';

    document.getElementById('feelsLike').textContent = `${Math.round(current.apparent_temperature)}°C`;
    document.getElementById('humidity').textContent = `${current.relative_humidity_2m}%`;
    document.getElementById('windSpeed').textContent = `${current.wind_speed_10m} km/h`;
    document.getElementById('pressure').textContent = `${Math.round(current.surface_pressure)} hPa`;

    const forecastRow = document.getElementById('forecastRow');
    forecastRow.innerHTML = '';

    // daily.time, daily.temperature_2m_max etc are parallel arrays —
    // index i across all of them describes the same day.
    daily.time.forEach((dateStr, i) => {
      const dayEl = document.createElement('div');
      dayEl.className = 'forecast-day';

      const label = document.createElement('span');
      label.className = 'day-label';
      label.textContent = new Date(dateStr).toLocaleDateString(undefined, { weekday: 'short' });

      const temp = document.createElement('span');
      temp.className = 'day-temp';
      const max = Math.round(daily.temperature_2m_max[i]);
      const min = Math.round(daily.temperature_2m_min[i]);
      temp.textContent = `${max}° / ${min}°`;

      dayEl.appendChild(label);
      dayEl.appendChild(temp);
      forecastRow.appendChild(dayEl);
    });

    weatherCard.classList.remove('hidden');
  }

  async function handleSearch(cityName) {
    const trimmed = cityName.trim();
    if (!trimmed) {
      setStatus('Please enter a city name.', 'error');
      return;
    }

    setLoading(true);
    setStatus('Fetching weather...', 'loading');
    weatherCard.classList.add('hidden');

    try {
      const location = await geocodeCity(trimmed);
      const weatherData = await fetchWeather(location.latitude, location.longitude);
      renderWeather(location, weatherData);
      setStatus('', null);
    } catch (error) {
      // Covers: network failure (fetch rejects), non-2xx response,
      // city not found, or any unexpected parsing error.
      if (error instanceof TypeError) {
        // fetch() throws a TypeError for network-level failures
        // (offline, DNS failure, CORS block, etc.)
        setStatus('Network error — check your internet connection and try again.', 'error');
      } else {
        setStatus(error.message, 'error');
      }
    } finally {
      setLoading(false);
    }
  }

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleSearch(cityInput.value);
  });

  // Load a default city on first visit so the dashboard isn't empty.
  handleSearch('Mumbai');
})();
