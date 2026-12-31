/* Weather Dashboard v2 — Bento Grid, Open-Meteo Extended, RainViewer Radar & Solar Arc */
(() => {
  'use strict';

  const $ = s => document.querySelector(s);
  const UNITS_KEY = 'qu_weather_units';
  const CITIES_KEY = 'qu_weather_cities';

  let unit = localStorage.getItem(UNITS_KEY) === 'F' ? 'F' : 'C';
  let savedCities = (() => {
    try {
      const list = JSON.parse(localStorage.getItem(CITIES_KEY) || 'null');
      return Array.isArray(list) && list.length ? list : [
        { name: 'London', lat: 51.5072, lon: -0.1276 },
        { name: 'New York', lat: 40.7128, lon: -74.006 },
        { name: 'Tokyo', lat: 35.6762, lon: 139.6503 },
      ];
    } catch { return [{ name: 'London', lat: 51.5072, lon: -0.1276 }]; }
  })();

  let currentCity = savedCities[0];
  let tempChart = null;
  let radarMap = null;
  let radarLayers = [];
  let radarFrames = [];
  let radarIdx = 0;
  let radarTimer = null;
  let radarMarker = null;

  function icons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
  }

  // Unit conversions
  const fmtTemp = c => unit === 'F' ? Math.round((c * 9) / 5 + 32) : Math.round(c);
  const fmtWind = kmh => unit === 'F' ? `${Math.round(kmh * 0.621371)} mph` : `${Math.round(kmh)} km/h`;
  const tempUnit = () => (unit === 'F' ? '°F' : '°C');

  // App Switcher
  $('#switcherBtn').addEventListener('click', e => {
    e.stopPropagation();
    $('#switcherMenu').classList.toggle('hidden');
  });
  document.addEventListener('click', () => $('#switcherMenu').classList.add('hidden'));

  // Unit Toggle
  function updateUnitBtn() {
    $('#unitLabel').textContent = unit === 'F' ? '°F · mph' : '°C · km/h';
    $('#tempUnitSym').textContent = tempUnit();
  }
  updateUnitBtn();
  $('#unitToggleBtn').addEventListener('click', () => {
    unit = unit === 'C' ? 'F' : 'C';
    localStorage.setItem(UNITS_KEY, unit);
    updateUnitBtn();
    loadWeather(currentCity);
    renderCompare();
  });

  // WMO Code mapping -> Lucide icon + description + theme class
  function wmoInfo(code, isDay = 1) {
    if (code === 0) return { desc: 'Clear sky', icon: isDay ? 'sun' : 'moon', theme: isDay ? 'theme-clear-day' : 'theme-night' };
    if (code <= 3) return { desc: 'Partly cloudy', icon: isDay ? 'cloud-sun' : 'cloud-moon', theme: isDay ? 'theme-clear-day' : 'theme-night' };
    if (code <= 48) return { desc: 'Foggy', icon: 'cloud-fog', theme: 'theme-rain' };
    if (code <= 67) return { desc: 'Rain', icon: 'cloud-rain', theme: 'theme-rain' };
    if (code <= 77) return { desc: 'Snow', icon: 'snowflake', theme: 'theme-rain' };
    if (code <= 82) return { desc: 'Showers', icon: 'cloud-drizzle', theme: 'theme-rain' };
    return { desc: 'Thunderstorm', icon: 'cloud-lightning', theme: 'theme-rain' };
  }

  function formatHourTime(iso) {
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  // Solar Arc SVG Calculation
  function updateSolarArc(sunriseIso, sunsetIso) {
    const sr = new Date(sunriseIso).getTime();
    const ss = new Date(sunsetIso).getTime();
    const now = Date.now();
    const progress = Math.max(0, Math.min(1, (now - sr) / Math.max(1, ss - sr)));

    const arcLen = 258;
    $('#solarProgressPath').setAttribute('stroke-dashoffset', String(arcLen * (1 - progress)));
    const angle = Math.PI * (1 - progress);
    const cx = 100 + 82 * Math.cos(angle);
    const cy = 92 - 82 * Math.sin(angle);
    $('#solarSunDot').setAttribute('cx', cx.toFixed(1));
    $('#solarSunDot').setAttribute('cy', cy.toFixed(1));

    $('#sunriseVal').textContent = formatHourTime(sunriseIso);
    $('#sunsetVal').textContent = formatHourTime(sunsetIso);

    if (now < sr) {
      const mins = Math.round((sr - now) / 60000);
      $('#solarDaylight').textContent = `Before sunrise (${Math.floor(mins / 60)}h ${mins % 60}m left)`;
    } else if (now > ss) {
      $('#solarDaylight').textContent = 'After sunset · Nighttime';
    } else {
      const mins = Math.round((ss - now) / 60000);
      $('#solarDaylight').textContent = `${Math.floor(mins / 60)}h ${mins % 60}m of daylight remaining`;
    }
  }

  // RainViewer Live Radar + CartoDB Dark Matter
  async function initRadar(lat, lon) {
    if (!radarMap) {
      radarMap = window.L.map('radarMap').setView([lat, lon], 7);
      window.L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; OpenStreetMap &copy; CARTO &copy; RainViewer',
        maxZoom: 18,
      }).addTo(radarMap);
    } else {
      radarMap.flyTo([lat, lon], 7, { duration: 0.9 });
    }
    if (radarMarker) radarMap.removeLayer(radarMarker);
    radarMarker = window.L.circleMarker([lat, lon], { radius: 6, color: '#fff', fillColor: '#8b5cf6', fillOpacity: 1, weight: 2 }).addTo(radarMap);

    if (radarFrames.length > 0) return;
    try {
      const r = await fetch('https://api.rainviewer.com/public/weather-maps.json');
      const data = await r.json();
      const past = (data.radar?.past || []).slice(-12);
      if (!past.length) {
        $('#radarTimestamp').textContent = 'Radar frames unavailable';
        return;
      }
      radarFrames = past;
      radarLayers = past.map(frame =>
        window.L.tileLayer(`https://tilecache.rainviewer.com${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, {
          opacity: 0,
          zIndex: 10,
        }).addTo(radarMap)
      );
      const scrubber = $('#radarScrubber');
      scrubber.min = '0';
      scrubber.max = String(past.length - 1);
      showRadarFrame(past.length - 1);
    } catch {
      $('#radarTimestamp').textContent = 'Unable to load RainViewer radar';
    }
  }

  function showRadarFrame(idx) {
    if (!radarLayers.length) return;
    radarIdx = ((idx % radarLayers.length) + radarLayers.length) % radarLayers.length;
    radarLayers.forEach((layer, i) => layer.setOpacity(i === radarIdx ? 0.65 : 0));
    $('#radarScrubber').value = String(radarIdx);
    const ts = radarFrames[radarIdx]?.time;
    $('#radarTimestamp').textContent = ts ? `Frame: ${new Date(ts * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : '';
  }

  $('#radarScrubber').addEventListener('input', e => showRadarFrame(Number(e.target.value)));
  $('#radarPlayBtn').addEventListener('click', () => {
    if (radarTimer) {
      clearInterval(radarTimer);
      radarTimer = null;
      $('#radarPlayBtn').innerHTML = '<i data-lucide="play" class="icon-sm"></i> Play';
    } else if (radarFrames.length) {
      radarTimer = setInterval(() => showRadarFrame(radarIdx + 1), 600);
      $('#radarPlayBtn').innerHTML = '<i data-lucide="pause" class="icon-sm"></i> Pause';
    }
    icons();
  });

  // Main Weather Fetch (Open-Meteo Extended + AQI)
  async function loadWeather(city) {
    currentCity = city;
    $('#loading').classList.remove('hidden');
    try {
      const wUrl = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}`
        + `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,cloud_cover,pressure_msl,wind_speed_10m`
        + `&hourly=temperature_2m,precipitation_probability,weather_code,dew_point_2m,visibility`
        + `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max`
        + `&timezone=auto&forecast_days=7`;
      const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${city.lat}&longitude=${city.lon}&current=us_aqi,pm2_5,pm10,ozone`;

      const [wRes, aqiRes] = await Promise.all([fetch(wUrl), fetch(aqiUrl)]);
      const w = await wRes.json();
      const aqi = await aqiRes.json().catch(() => ({}));

      const cur = w.current;
      const info = wmoInfo(cur.weather_code, cur.is_day);
      document.body.className = info.theme;

      $('#cityName').textContent = city.name;
      $('#currentTemp').textContent = fmtTemp(cur.temperature_2m);
      $('#weatherDesc').textContent = info.desc;
      $('#feelsLikeLine').textContent = `Feels like ${fmtTemp(cur.apparent_temperature)}${tempUnit()}`;
      $('#weatherIconWrap').innerHTML = `<i data-lucide="${info.icon}"></i>`;

      $('#mHumidity').textContent = `${cur.relative_humidity_2m}%`;
      $('#mWind').textContent = fmtWind(cur.wind_speed_10m);
      $('#mPressure').textContent = `${Math.round(cur.pressure_msl)} hPa`;
      $('#mUv').textContent = w.daily.uv_index_max[0]?.toFixed(1) ?? '—';
      const visKm = (w.hourly.visibility?.[0] ?? 10000) / 1000;
      $('#mVis').textContent = unit === 'F' ? `${(visKm * 0.621).toFixed(1)} mi` : `${visKm.toFixed(1)} km`;
      const dewC = w.hourly.dew_point_2m?.[0] ?? 0;
      $('#mCloudDew').textContent = `${cur.cloud_cover}% · ${fmtTemp(dewC)}${tempUnit()}`;

      // Hourly Row (next 24)
      const hLabels = [], hTemps = [], hPrecip = [];
      let hHtml = '';
      for (let i = 0; i < 24; i++) {
        const t = w.hourly.time[i];
        const tempC = w.hourly.temperature_2m[i];
        const prob = w.hourly.precipitation_probability[i] ?? 0;
        const hInfo = wmoInfo(w.hourly.weather_code[i], 1);
        const lbl = new Date(t).toLocaleTimeString([], { hour: 'numeric' });
        hLabels.push(lbl); hTemps.push(fmtTemp(tempC)); hPrecip.push(prob);
        if (i % 2 === 0) {
          hHtml += `<div class="hour-card"><div style="color:var(--text-muted);">${lbl}</div><i data-lucide="${hInfo.icon}" class="icon" style="margin-top:0.25rem;color:#c4b5fd;"></i><strong>${fmtTemp(tempC)}°</strong><div style="color:#38bdf8;font-size:0.7rem;">${prob}%</div></div>`;
        }
      }
      $('#hourlyForecast').innerHTML = hHtml;

      // Chart.js Temp + Precip
      if (tempChart) tempChart.destroy();
      tempChart = new window.Chart($('#tempChart').getContext('2d'), {
        type: 'line',
        data: {
          labels: hLabels,
          datasets: [
            { label: `Temp (${tempUnit()})`, data: hTemps, borderColor: '#8b5cf6', backgroundColor: 'rgba(139,92,246,0.16)', tension: 0.35, fill: true, yAxisID: 'y' },
            { label: 'Precip %', data: hPrecip, type: 'bar', backgroundColor: 'rgba(56,189,248,0.28)', yAxisID: 'y1' },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { labels: { color: '#94a3b8', font: { size: 11 } } } },
          scales: {
            x: { ticks: { color: '#94a3b8', maxTicksLimit: 8 }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y: { ticks: { color: '#c4b5fd' }, grid: { color: 'rgba(255,255,255,0.05)' } },
            y1: { position: 'right', min: 0, max: 100, ticks: { color: '#38bdf8' }, grid: { display: false } },
          },
        },
      });

      // 7-Day Forecast
      const minAll = Math.min(...w.daily.temperature_2m_min);
      const maxAll = Math.max(...w.daily.temperature_2m_max);
      const span = Math.max(1, maxAll - minAll);
      $('#dailyForecast').innerHTML = w.daily.time.map((dt, i) => {
        const day = i === 0 ? 'Today' : new Date(dt + 'T12:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
        const dInfo = wmoInfo(w.daily.weather_code[i], 1);
        const lo = w.daily.temperature_2m_min[i];
        const hi = w.daily.temperature_2m_max[i];
        const leftPct = ((lo - minAll) / span) * 100;
        const widthPct = Math.max(8, ((hi - lo) / span) * 100);
        return `<div class="day-row">
          <span>${day}</span>
          <i data-lucide="${dInfo.icon}" class="icon" style="color:#c4b5fd;"></i>
          <span style="color:var(--text-muted);text-align:right;">${fmtTemp(lo)}°</span>
          <div class="temp-bar-bg"><div class="temp-bar-fill" style="left:${leftPct}%;width:${widthPct}%;"></div></div>
          <strong>${fmtTemp(hi)}°</strong>
        </div>`;
      }).join('');

      // Air Quality
      const ac = aqi.current || {};
      const aqiVal = ac.us_aqi ?? 25;
      const aqiLabel = aqiVal <= 50 ? 'Good' : aqiVal <= 100 ? 'Moderate' : 'Elevated';
      $('#aqiData').innerHTML = `
        <div class="aqi-box"><small>US AQI</small><strong style="color:${aqiVal <= 50 ? '#34d399' : '#fbbf24'};">${aqiVal} (${aqiLabel})</strong></div>
        <div class="aqi-box"><small>PM2.5</small><strong>${ac.pm2_5 ?? '—'} µg/m³</strong></div>
        <div class="aqi-box"><small>PM10</small><strong>${ac.pm10 ?? '—'} µg/m³</strong></div>
        <div class="aqi-box"><small>Ozone</small><strong>${ac.ozone ?? '—'} µg/m³</strong></div>`;
      $('#healthAdvice').textContent = aqiVal <= 50
        ? 'Air quality is ideal for outdoor exercise, cycling, and open ventilation.'
        : aqiVal <= 100
          ? 'Air quality is acceptable; unusually sensitive individuals may prefer lighter outdoor activity.'
          : 'Elevated particulates detected. Consider limiting prolonged intense outdoor exertion.';

      // Solar Arc
      updateSolarArc(w.daily.sunrise[0], w.daily.sunset[0]);
      initRadar(city.lat, city.lon);
      icons();
    } catch (e) {
      $('#weatherDesc').textContent = 'Failed to fetch weather';
    } finally {
      $('#loading').classList.add('hidden');
    }
  }

  // Saved Cities Pills & Comparison
  function saveCities() {
    localStorage.setItem(CITIES_KEY, JSON.stringify(savedCities.slice(0, 5)));
    renderSavedPills();
    renderCompare();
  }
  function renderSavedPills() {
    $('#savedCitiesBar').innerHTML = savedCities.map((c, i) => `
      <span class="city-pill" data-idx="${i}">
        <span>${c.name}</span>
        ${savedCities.length > 1 ? `<button type="button" data-rm="${i}" aria-label="Remove ${c.name}">&times;</button>` : ''}
      </span>`).join('');
    $('#savedCitiesBar').querySelectorAll('.city-pill').forEach(pill => {
      pill.addEventListener('click', e => {
        if (e.target.dataset.rm !== undefined) {
          savedCities.splice(Number(e.target.dataset.rm), 1);
          saveCities();
        } else {
          loadWeather(savedCities[Number(pill.dataset.idx)]);
        }
      });
    });
  }

  async function renderCompare() {
    const subset = savedCities.slice(0, 3);
    const cards = await Promise.all(subset.map(async c => {
      try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day`);
        const d = await r.json();
        const inf = wmoInfo(d.current.weather_code, d.current.is_day);
        return `<div class="compare-card">
          <div style="display:flex;justify-content:space-between;align-items:center;"><strong>${c.name}</strong><i data-lucide="${inf.icon}" class="icon" style="color:#c4b5fd;"></i></div>
          <div style="font-size:1.7rem;font-weight:800;margin:0.35rem 0;">${fmtTemp(d.current.temperature_2m)}${tempUnit()}</div>
          <div style="font-size:0.8rem;color:var(--text-muted);">${inf.desc} · ${d.current.relative_humidity_2m}% RH · ${fmtWind(d.current.wind_speed_10m)}</div>
        </div>`;
      } catch {
        return `<div class="compare-card"><strong>${c.name}</strong><div style="color:var(--text-muted);font-size:0.8rem;">Unavailable</div></div>`;
      }
    }));
    $('#compareGrid').innerHTML = cards.join('');
    icons();
  }

  async function searchCity(query) {
    const q = query.trim();
    if (!q) return;
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1`);
    const d = await r.json();
    if (!d.results || !d.results.length) return;
    const hit = d.results[0];
    loadWeather({ name: `${hit.name}${hit.country_code ? `, ${hit.country_code}` : ''}`, lat: hit.latitude, lon: hit.longitude });
  }

  $('#searchBtn').addEventListener('click', () => searchCity($('#cityInput').value));
  $('#cityInput').addEventListener('keydown', e => { if (e.key === 'Enter') searchCity($('#cityInput').value); });
  $('#geoBtn').addEventListener('click', () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos => {
      loadWeather({ name: 'My Location', lat: pos.coords.latitude, lon: pos.coords.longitude });
    });
  });
  $('#saveCityBtn').addEventListener('click', () => {
    if (!savedCities.some(c => c.name === currentCity.name)) {
      savedCities.unshift(currentCity);
      saveCities();
    }
  });

  // Init
  renderSavedPills();
  loadWeather(currentCity);
  renderCompare();
  icons();
})();
