/* Weco Weather v2.0 — frontend only. Data: Open-Meteo (no key). */
(function () {
  'use strict';
  var L = window.WecoLogic;
  var $ = function (id) { return document.getElementById(id); };

  var DEFAULT_LOC = { name: 'Nsukka', region: 'Enugu State', country: 'Nigeria', lat: 6.85783, lon: 7.39577 };
  var QUICK = [
    { name: 'Lagos', region: 'Lagos State', country: 'Nigeria', lat: 6.45407, lon: 3.39467 },
    { name: 'Abuja', region: 'Federal Capital Territory', country: 'Nigeria', lat: 9.05785, lon: 7.49508 },
    { name: 'Enugu', region: 'Enugu State', country: 'Nigeria', lat: 6.44132, lon: 7.49883 },
    { name: 'Nsukka', region: 'Enugu State', country: 'Nigeria', lat: 6.85783, lon: 7.39577 },
    { name: 'Kano', region: 'Kano State', country: 'Nigeria', lat: 12.00218, lon: 8.59196 },
    { name: 'Port Harcourt', region: 'Rivers State', country: 'Nigeria', lat: 5.01565, lon: 6.98394 },
    { name: 'Ibadan', region: 'Oyo State', country: 'Nigeria', lat: 7.37756, lon: 3.90591 },
    { name: 'Jos', region: 'Plateau State', country: 'Nigeria', lat: 9.89653, lon: 8.85833 }
  ];

  var state = {
    loc: load('weco.loc', DEFAULT_LOC),
    unit: load('weco.unit', 'C'),
    favourites: load('weco.favourites', []),
    data: null,        // {forecast, air, fetchedAt}
    stale: false,
    searchResults: []
  };

  function load(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ } }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._h); toast._h = setTimeout(function () { t.hidden = true; }, 3200);
  }
  function setStatus(msg, isError) {
    var el = $('statusBar');
    el.textContent = msg || '';
    el.className = 'status-bar' + (isError ? ' error' : '');
  }

  /* ---------- icons (inline SVG, stroke style) ---------- */
  function icon(name) {
    var cloud = '<path d="M20 46h26a10 10 0 0 0 1.6-19.9A15 15 0 0 0 18.6 30 9.5 9.5 0 0 0 20 46z" fill="rgba(120,180,240,.25)" stroke="#7db9f2" stroke-width="3" stroke-linejoin="round"/>';
    var sun = '<circle cx="32" cy="30" r="11" fill="#f6cd63" stroke="#e09a1f" stroke-width="3"/>' +
      '<g stroke="#e09a1f" stroke-width="3.4" stroke-linecap="round">' +
      '<path d="M32 8v6M32 46v6M10 30h6M48 30h6M16.5 14.5l4.2 4.2M43.3 41.3l4.2 4.2M47.5 14.5l-4.2 4.2M20.7 41.3l-4.2 4.2"/></g>';
    var moon = '<path d="M44 40A17 17 0 1 1 24 12a13.5 13.5 0 0 0 20 28z" fill="#f6cd63" stroke="#e09a1f" stroke-width="3" stroke-linejoin="round"/>';
    var drops = '<g stroke="#57b8ff" stroke-width="3.6" stroke-linecap="round"><path d="M24 52l-2.5 6M34 52l-2.5 6M44 52l-2.5 6"/></g>';
    var body = {
      'sun': sun,
      'moon': moon,
      'cloud': cloud,
      'cloud-sun': '<circle cx="44" cy="18" r="8" fill="#f6cd63" stroke="#e09a1f" stroke-width="3"/>' +
        '<g stroke="#e09a1f" stroke-width="3" stroke-linecap="round"><path d="M44 4v4M58 18h-4M54 8l-3 3"/></g>' + cloud,
      'cloud-moon': '<path d="M52 26a10 10 0 1 1-12-16 8 8 0 0 0 12 16z" fill="#f6cd63" stroke="#e09a1f" stroke-width="2.6" stroke-linejoin="round"/>' + cloud,
      'fog': cloud + '<g stroke="#9db4cf" stroke-width="3.4" stroke-linecap="round"><path d="M20 53h24M25 59h16"/></g>',
      'drizzle': cloud + '<g stroke="#57b8ff" stroke-width="3.4" stroke-linecap="round"><path d="M25 53v3M34 53v3M43 53v3"/></g>',
      'rain': cloud + drops,
      'snow': cloud + '<g fill="#cfe6fb"><circle cx="25" cy="55" r="2.4"/><circle cx="34" cy="58" r="2.4"/><circle cx="43" cy="55" r="2.4"/></g>',
      'thunder': cloud + '<path d="M35 46l-7 11h6l-3 8 10-13h-6.5l4-6z" fill="#f6cd63" stroke="#e09a1f" stroke-width="2" stroke-linejoin="round"/>'
    }[name] || cloud;
    return '<svg viewBox="0 0 64 64" role="img" aria-hidden="true">' + body + '</svg>';
  }

  /* ---------- data ---------- */
  function forecastUrl(loc) {
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m' +
      '&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,uv_index,visibility' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum,precipitation_probability_max,wind_gusts_10m_max' +
      '&timezone=auto&forecast_days=7';
  }
  function airUrl(loc) {
    return 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + loc.lat + '&longitude=' + loc.lon +
      '&current=us_aqi,pm2_5,pm10,dust&timezone=auto';
  }
  function cacheKey(loc) { return 'weco.cache.' + loc.lat.toFixed(3) + ',' + loc.lon.toFixed(3); }

  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  function loadWeather(loc, opts) {
    opts = opts || {};
    state.loc = loc;
    save('weco.loc', loc);
    renderPlace();
    renderFavourites();
    var cached = load(cacheKey(loc), null);
    if (cached && cached.forecast) {
      state.data = cached;
      state.stale = true;
      renderAll();
    }
    if (!opts.silent) setStatus('Fetching live weather for ' + loc.name + '…');
    return Promise.all([
      fetchJson(forecastUrl(loc)),
      fetchJson(airUrl(loc)).catch(function () { return null; })
    ]).then(function (res) {
      state.data = { forecast: res[0], air: res[1], fetchedAt: Date.now() };
      state.stale = false;
      save(cacheKey(loc), state.data);
      setStatus('');
      renderAll();
    }).catch(function () {
      if (state.data && state.data.forecast) {
        state.stale = true;
        setStatus('Could not reach the weather service — showing the last saved forecast for ' + loc.name + '.', true);
        renderAll();
      } else {
        setStatus('Could not load weather for ' + loc.name + '. Check your connection and tap Refresh.', true);
      }
    });
  }

  /* ---------- rendering ---------- */
  function renderPlace() {
    $('placeName').textContent = state.loc.name;
    var meta = [state.loc.region, state.loc.country].filter(Boolean).join(', ');
    $('placeMeta').textContent = meta || (state.loc.lat.toFixed(2) + '°, ' + state.loc.lon.toFixed(2) + '°');
    var isFav = state.favourites.some(function (f) { return sameLoc(f, state.loc); });
    var btn = $('favBtn');
    btn.setAttribute('aria-pressed', isFav ? 'true' : 'false');
    btn.textContent = isFav ? '★ Saved' : '☆ Save place';
  }
  function sameLoc(a, b) { return Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01; }

  function timeOfDay(iso) {
    var h = parseInt(String(iso).slice(11, 13), 10);
    var m = String(iso).slice(14, 16);
    if (isNaN(h)) return '';
    var suffix = h >= 12 ? 'PM' : 'AM';
    return (h % 12 === 0 ? 12 : h % 12) + ':' + m + ' ' + suffix;
  }

  function renderAll() {
    if (!state.data || !state.data.forecast) return;
    var f = state.data.forecast, air = state.data.air;
    var cur = f.current, hourly = f.hourly, daily = f.daily;
    var idx = L.nowIndex(hourly.time, cur.time);
    var info = L.wmoInfo(cur.weather_code, cur.is_day);
    var unit = state.unit;

    $('condIcon').innerHTML = icon(info.icon);
    $('tempNow').textContent = L.fmtTemp(cur.temperature_2m, unit);
    $('condLabel').textContent = info.label;

    var stamp = $('updatedStamp');
    var when = new Date(state.data.fetchedAt);
    var hh = when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (state.stale) {
      stamp.textContent = 'Saved forecast from ' + hh + ' — tap Refresh for live data';
      stamp.className = 'stamp stale';
    } else {
      stamp.textContent = 'Live · updated ' + hh + ' · local time ' + timeOfDay(cur.time);
      stamp.className = 'stamp';
    }

    var rainToday = daily.precipitation_probability_max ? daily.precipitation_probability_max[0] : null;
    $('heroSummary').textContent =
      'Feels like ' + L.fmtTempUnit(cur.apparent_temperature, unit) +
      ' · Today ' + L.fmtTemp(daily.temperature_2m_min[0], unit) + ' to ' + L.fmtTemp(daily.temperature_2m_max[0], unit) +
      (rainToday != null ? ' · ' + Math.round(rainToday) + '% chance of rain today' : '') + '.';

    var uvNow = hourly.uv_index ? hourly.uv_index[idx] : null;
    var vis = hourly.visibility ? hourly.visibility[idx] : null;
    var stats = [
      ['Feels like', L.fmtTempUnit(cur.apparent_temperature, unit), ''],
      ['Humidity', Math.round(cur.relative_humidity_2m) + '%', ''],
      ['Wind', Math.round(cur.wind_speed_10m) + ' km/h', L.windCompass(cur.wind_direction_10m) + ' · gusts ' + Math.round(cur.wind_gusts_10m) + ' km/h'],
      ['UV index', uvNow == null ? '--' : uvNow.toFixed(1), L.uvLabel(uvNow) + (daily.uv_index_max ? ' · max today ' + daily.uv_index_max[0].toFixed(1) : '')],
      ['Pressure', Math.round(cur.pressure_msl) + ' hPa', 'Cloud cover ' + Math.round(cur.cloud_cover) + '%'],
      ['Visibility', vis == null ? '--' : (vis / 1000).toFixed(vis >= 10000 ? 0 : 1) + ' km', cur.precipitation > 0 ? 'Rain last hour ' + cur.precipitation.toFixed(1) + ' mm' : 'No rain in the last hour']
    ];
    $('heroGrid').innerHTML = stats.map(function (s) {
      return '<div class="stat"><div class="s-label">' + esc(s[0]) + '</div><div class="s-value">' + esc(s[1]) + '</div>' +
        (s[2] ? '<div class="s-note">' + esc(s[2]) + '</div>' : '') + '</div>';
    }).join('');

    /* rain banner */
    var outlook = L.rainOutlook(hourly, idx, cur.precipitation);
    var rb = $('rainBanner');
    if (outlook) {
      rb.hidden = false;
      rb.innerHTML = '<strong>🌧 Rain outlook:</strong> ' + esc(outlook.text);
    } else {
      rb.hidden = true;
      rb.innerHTML = '';
    }

    /* heads-ups */
    var ups = L.headsUps(f, air, idx);
    var hu = $('headsUp');
    if (ups.length) {
      hu.hidden = false;
      hu.innerHTML = '<strong>⚠ Forecast heads-up for ' + esc(state.loc.name) + '</strong><ul>' +
        ups.map(function (u) { return '<li>' + esc(u.text) + '</li>'; }).join('') + '</ul>' +
        '<p class="banner-note">Forecast-based guidance from Weco — not an official warning. Official warnings: <a href="https://nimet.gov.ng" target="_blank" rel="noopener">NiMet</a>.</p>';
    } else {
      hu.hidden = true;
      hu.innerHTML = '';
    }

    /* hourly */
    var hoursHtml = '';
    for (var i = idx; i < Math.min(idx + 24, hourly.time.length); i++) {
      var hInfo = L.wmoInfo(hourly.weather_code[i], isDayHour(hourly.time[i], daily));
      var prob = hourly.precipitation_probability ? hourly.precipitation_probability[i] : null;
      var mm = hourly.precipitation ? hourly.precipitation[i] : null;
      hoursHtml += '<div class="hour' + (i === idx ? ' now' : '') + '">' +
        '<div class="h-time">' + (i === idx ? 'Now' : L.hourLabel(hourly.time[i])) + '</div>' +
        icon(hInfo.icon) +
        '<div class="h-temp">' + L.fmtTemp(hourly.temperature_2m[i], unit) + '</div>' +
        '<div class="h-rain">' + (prob == null ? '—' : Math.round(prob) + '% rain') + '</div>' +
        '<div class="rain-bar"><span style="width:' + (prob == null ? 0 : Math.min(100, prob)) + '%"></span></div>' +
        '<div class="h-mm">' + (mm != null && mm > 0 ? mm.toFixed(1) + ' mm' : '&nbsp;') + '</div></div>';
    }
    $('hourlyStrip').innerHTML = hoursHtml;

    /* daily */
    var weekMin = Math.min.apply(null, daily.temperature_2m_min);
    var weekMax = Math.max.apply(null, daily.temperature_2m_max);
    var span = Math.max(1, weekMax - weekMin);
    $('dailyList').innerHTML = daily.time.map(function (dateIso, d) {
      var dInfo = L.wmoInfo(daily.weather_code[d], 1);
      var lo = daily.temperature_2m_min[d], hi = daily.temperature_2m_max[d];
      var left = ((lo - weekMin) / span * 100).toFixed(1);
      var width = Math.max(4, (hi - lo) / span * 100).toFixed(1);
      var prob = daily.precipitation_probability_max ? daily.precipitation_probability_max[d] : null;
      var mm = daily.precipitation_sum ? daily.precipitation_sum[d] : null;
      return '<div class="day">' +
        '<div><div class="d-name">' + esc(dayName(dateIso, d)) + '</div><div class="d-date">' + esc(shortDate(dateIso)) + '</div></div>' +
        icon(dInfo.icon) +
        '<div><div class="d-range"><span>' + L.fmtTemp(lo, unit) + '</span>' +
        '<span class="range-track"><span class="range-fill" style="left:' + left + '%;width:' + width + '%"></span></span>' +
        '<span>' + L.fmtTemp(hi, unit) + '</span></div>' +
        '<div class="d-cond">' + esc(dInfo.label) + '</div></div>' +
        '<div class="d-rain">' + (prob == null ? '—' : Math.round(prob) + '%') +
        (mm != null && mm > 0 ? '<br>' + mm.toFixed(1) + ' mm' : '') + '</div></div>';
    }).join('');

    renderAir(air);
    renderSun(daily, cur);
  }

  function isDayHour(iso, daily) {
    var h = parseInt(String(iso).slice(11, 13), 10);
    return h >= 6 && h < 19 ? 1 : 0;
  }
  function dayName(dateIso, d) {
    if (d === 0) return 'Today';
    var dt = new Date(dateIso + 'T12:00:00');
    return dt.toLocaleDateString([], { weekday: 'short' });
  }
  function shortDate(dateIso) {
    var dt = new Date(dateIso + 'T12:00:00');
    return dt.toLocaleDateString([], { day: 'numeric', month: 'short' });
  }

  function renderAir(air) {
    var el = $('airCard');
    if (!air || !air.current) {
      el.innerHTML = '<p class="air-note">Air quality data is unavailable right now.</p>';
      return;
    }
    var c = air.current;
    var info = L.aqiLabel(c.us_aqi);
    el.innerHTML =
      '<div class="aqi-big"><span class="aqi-num">' + Math.round(c.us_aqi) + '</span>' +
      '<span><span class="aqi-label">' + esc(info.label) + '</span><br><span class="muted">US air quality index</span></span></div>' +
      '<div class="air-grid">' +
      airStat('PM2.5', c.pm2_5) + airStat('PM10', c.pm10) + airStat('Dust', c.dust) +
      '</div><p class="air-note">' + esc(info.note) + '</p>';
  }
  function airStat(label, v) {
    return '<div class="stat"><div class="s-label">' + label + '</div><div class="s-value">' +
      (v == null ? '--' : Math.round(v)) + '</div><div class="s-note">µg/m³</div></div>';
  }

  function renderSun(daily, cur) {
    var rise = daily.sunrise[0], set = daily.sunset[0];
    var riseMin = minutesOf(rise), setMin = minutesOf(set), nowMin = minutesOf(cur.time);
    var pct = Math.max(0, Math.min(100, (nowMin - riseMin) / Math.max(1, setMin - riseMin) * 100));
    var lenMin = setMin - riseMin;
    var lenTxt = Math.floor(lenMin / 60) + 'h ' + (lenMin % 60) + 'm of daylight';
    var note = nowMin < riseMin ? 'Sunrise is still ahead today.'
      : nowMin > setMin ? 'The sun has set for today.'
      : 'The sun is up — sunset at ' + timeOfDay(set) + '.';
    $('sunCard').innerHTML =
      '<div class="sun-row">' +
      '<div class="sun-item"><div class="s-label">Sunrise</div><div class="s-value">' + timeOfDay(rise) + '</div></div>' +
      '<div class="sun-item"><div class="s-label">Sunset</div><div class="s-value">' + timeOfDay(set) + '</div></div>' +
      '</div><div class="sun-track"><div class="sun-fill" style="width:' + pct.toFixed(1) + '%"></div></div>' +
      '<p class="sun-note">' + esc(lenTxt) + ' · ' + esc(note) + '</p>';
  }
  function minutesOf(iso) {
    return parseInt(String(iso).slice(11, 13), 10) * 60 + parseInt(String(iso).slice(14, 16), 10);
  }

  /* ---------- favourites + quick picks ---------- */
  function renderFavourites() {
    var row = $('favRow');
    if (!state.favourites.length) { row.innerHTML = ''; return; }
    row.innerHTML = '<span class="chip-label">Saved</span>' + state.favourites.map(function (f, i) {
      return '<button class="chip" data-fav="' + i + '">★ ' + esc(f.name) +
        ' <span class="chip-x" data-unfav="' + i + '" title="Remove">×</span></button>';
    }).join('');
  }
  function renderQuick() {
    $('quickRow').innerHTML = QUICK.map(function (q, i) {
      return '<button class="chip" data-quick="' + i + '">' + esc(q.name) + '</button>';
    }).join('');
  }

  /* ---------- search + geolocation ---------- */
  var searchTimer = null;
  function doSearch(q) {
    q = q.trim();
    if (q.length < 2) { $('searchResults').hidden = true; return; }
    fetchJson('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(q) + '&count=6&language=en&format=json')
      .then(function (d) {
        state.searchResults = (d.results || []).map(function (r) {
          return { name: r.name, region: r.admin1 || '', country: r.country || '', lat: r.latitude, lon: r.longitude };
        });
        var box = $('searchResults');
        if (!state.searchResults.length) {
          box.innerHTML = '<p class="muted" style="margin:4px 2px">No place found for “' + esc(q) + '”. Try a nearby bigger town.</p>';
        } else {
          box.innerHTML = state.searchResults.map(function (r, i) {
            return '<button class="result-item" data-result="' + i + '"><span><strong>' + esc(r.name) + '</strong></span>' +
              '<span class="r-meta">' + esc([r.region, r.country].filter(Boolean).join(', ')) + '</span></button>';
          }).join('');
        }
        box.hidden = false;
      })
      .catch(function () { setStatus('Search is unavailable right now. Check your connection.', true); });
  }

  function useGeolocation() {
    if (!navigator.geolocation) { toast('Location is not available on this device'); return; }
    setStatus('Finding your location…');
    navigator.geolocation.getCurrentPosition(function (pos) {
      setStatus('');
      loadWeather({ name: 'My location', region: '', country: '', lat: pos.coords.latitude, lon: pos.coords.longitude });
    }, function () {
      setStatus('Location permission was not granted — showing ' + state.loc.name + ' instead.', true);
    }, { timeout: 10000, maximumAge: 600000 });
  }

  /* ---------- share card ---------- */
  function drawShareCard() {
    var canvas = $('shareCanvas');
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    var f = state.data.forecast, cur = f.current, daily = f.daily, hourly = f.hourly;
    var idx = L.nowIndex(hourly.time, cur.time);
    var info = L.wmoInfo(cur.weather_code, cur.is_day);
    var unit = state.unit;

    var grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0a1a30'); grad.addColorStop(0.6, '#0d2a4a'); grad.addColorStop(1, '#081120');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    glow(ctx, 180, 160, 340, 'rgba(29,127,224,0.55)');
    glow(ctx, 920, 300, 300, 'rgba(242,193,78,0.35)');
    glow(ctx, 540, 1280, 380, 'rgba(14,116,144,0.5)');

    ctx.fillStyle = '#f2c14e';
    ctx.font = '800 34px "Public Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('W E C O   W E A T H E R', W / 2, 120);

    ctx.fillStyle = '#eef4fc';
    ctx.font = '700 84px "Fraunces", Georgia, serif';
    ctx.fillText(state.loc.name, W / 2, 240);
    ctx.font = '500 36px "Public Sans", sans-serif';
    ctx.fillStyle = '#bccfe4';
    ctx.fillText([state.loc.region, state.loc.country].filter(Boolean).join(', '), W / 2, 295);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 300px "Fraunces", Georgia, serif';
    ctx.fillText(L.fmtTemp(cur.temperature_2m, unit), W / 2, 620);

    ctx.font = '700 52px "Public Sans", sans-serif';
    ctx.fillStyle = '#eef4fc';
    ctx.fillText(info.label, W / 2, 700);
    ctx.font = '500 38px "Public Sans", sans-serif';
    ctx.fillStyle = '#bccfe4';
    ctx.fillText('Feels like ' + L.fmtTempUnit(cur.apparent_temperature, unit) +
      '  ·  ' + L.fmtTemp(daily.temperature_2m_min[0], unit) + ' to ' + L.fmtTemp(daily.temperature_2m_max[0], unit) + ' today', W / 2, 762);

    var outlook = L.rainOutlook(hourly, idx, cur.precipitation);
    var rainLine = outlook ? outlook.text
      : 'Rain chance today: ' + Math.round(daily.precipitation_probability_max[0] || 0) + '%';
    wrapText(ctx, '🌧 ' + rainLine, W / 2, 850, 880, 48, '600 40px "Public Sans", sans-serif', '#a8d4fb');

    /* next 6 hours */
    var x0 = 110, bw = (W - 220) / 6;
    ctx.textAlign = 'center';
    for (var i = 0; i < 6; i++) {
      var hi = idx + i;
      if (hi >= hourly.time.length) break;
      var cx = x0 + bw * i + bw / 2;
      ctx.fillStyle = '#9db4cf'; ctx.font = '700 30px "Public Sans", sans-serif';
      ctx.fillText(i === 0 ? 'Now' : L.hourLabel(hourly.time[hi]), cx, 1030);
      ctx.fillStyle = '#ffffff'; ctx.font = '800 44px "Public Sans", sans-serif';
      ctx.fillText(L.fmtTemp(hourly.temperature_2m[hi], unit), cx, 1095);
      var prob = hourly.precipitation_probability ? hourly.precipitation_probability[hi] : null;
      ctx.fillStyle = '#57b8ff'; ctx.font = '700 30px "Public Sans", sans-serif';
      ctx.fillText(prob == null ? '—' : Math.round(prob) + '%', cx, 1150);
    }

    ctx.fillStyle = '#9db4cf'; ctx.font = '600 32px "Public Sans", sans-serif';
    ctx.fillText('weco.husli.online · Weather data by Open-Meteo.com', W / 2, 1265);
    return canvas;
  }
  function glow(ctx, x, y, r, color) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function wrapText(ctx, text, cx, y, maxWidth, lineHeight, font, color) {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center';
    var words = text.split(' '), line = '', lines = [];
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
      else line = test;
    });
    if (line) lines.push(line);
    lines.slice(0, 3).forEach(function (l, i) { ctx.fillText(l, cx, y + i * lineHeight); });
  }

  function shareCard() {
    if (!state.data || !state.data.forecast) { toast('Weather is still loading'); return; }
    if (!$('shareCanvas').getContext) { toast('Sharing is not available in this browser'); return; }
    var canvas = drawShareCard();
    canvas.toBlob(function (blob) {
      if (!blob) { toast('Could not create the card'); return; }
      var file = new File([blob], 'weco-' + state.loc.name.toLowerCase().replace(/\s+/g, '-') + '.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: 'Weco Weather — ' + state.loc.name }).catch(function () { /* dismissed */ });
      } else {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
        toast('Forecast card downloaded');
      }
    }, 'image/png');
  }

  /* ---------- theme / unit / install ---------- */
  function applyTheme() {
    var t = document.documentElement.dataset.theme;
    $('themeBtn').textContent = t === 'dark' ? '☀' : '☾';
    $('themeColor').setAttribute('content', t === 'dark' ? '#081120' : '#e9f2fa');
  }
  function applyUnit() {
    $('unitC').setAttribute('aria-pressed', state.unit === 'C' ? 'true' : 'false');
    $('unitF').setAttribute('aria-pressed', state.unit === 'F' ? 'true' : 'false');
  }

  var deferredInstall = null;
  function isIOS() {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstall = e;
    if (!isIOS() && !isStandalone()) $('installBtn').hidden = false;
  });
  window.addEventListener('appinstalled', function () { $('installBtn').hidden = true; deferredInstall = null; });

  /* ---------- events ---------- */
  function init() {
    applyTheme(); applyUnit(); renderQuick(); renderPlace(); renderFavourites();

    $('themeBtn').addEventListener('click', function () {
      var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      save('weco.theme', next);
      applyTheme();
    });
    $('unitC').addEventListener('click', function () { state.unit = 'C'; save('weco.unit', 'C'); applyUnit(); renderAll(); });
    $('unitF').addEventListener('click', function () { state.unit = 'F'; save('weco.unit', 'F'); applyUnit(); renderAll(); });
    $('refreshBtn').addEventListener('click', function () { loadWeather(state.loc); });
    $('shareBtn').addEventListener('click', shareCard);
    $('geoBtn').addEventListener('click', useGeolocation);
    $('installBtn').addEventListener('click', function () {
      if (!deferredInstall) return;
      deferredInstall.prompt();
      deferredInstall.userChoice.then(function (choice) {
        if (choice.outcome === 'accepted') $('installBtn').hidden = true;
        deferredInstall = null;
      });
    });
    $('favBtn').addEventListener('click', function () {
      var i = state.favourites.findIndex(function (f) { return sameLoc(f, state.loc); });
      if (i >= 0) { state.favourites.splice(i, 1); toast('Removed from saved places'); }
      else { state.favourites.push(state.loc); toast(state.loc.name + ' saved'); }
      save('weco.favourites', state.favourites);
      renderPlace(); renderFavourites();
    });

    $('searchInput').addEventListener('input', function (e) {
      clearTimeout(searchTimer);
      var q = e.target.value;
      searchTimer = setTimeout(function () { doSearch(q); }, 350);
    });
    $('searchForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.searchResults.length) selectResult(0);
      else doSearch($('searchInput').value);
    });
    $('searchResults').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-result]');
      if (btn) selectResult(parseInt(btn.dataset.result, 10));
    });
    $('quickRow').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-quick]');
      if (btn) loadWeather(QUICK[parseInt(btn.dataset.quick, 10)]);
    });
    $('favRow').addEventListener('click', function (e) {
      var x = e.target.closest('[data-unfav]');
      if (x) {
        state.favourites.splice(parseInt(x.dataset.unfav, 10), 1);
        save('weco.favourites', state.favourites);
        renderPlace(); renderFavourites();
        return;
      }
      var btn = e.target.closest('[data-fav]');
      if (btn) loadWeather(state.favourites[parseInt(btn.dataset.fav, 10)]);
    });

    /* gentle refresh: every 15 min while visible, or on return if stale */
    setInterval(function () {
      if (document.visibilityState === 'visible') loadWeather(state.loc, { silent: true });
    }, 15 * 60 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && state.data &&
          Date.now() - state.data.fetchedAt > 15 * 60 * 1000) {
        loadWeather(state.loc, { silent: true });
      }
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(function () { /* offline support optional */ });
    }

    /* first load: saved place (or Nsukka); silently use geolocation only if already granted */
    loadWeather(state.loc);
    if (navigator.permissions && navigator.geolocation && !load('weco.loc', null)) {
      navigator.permissions.query({ name: 'geolocation' }).then(function (p) {
        if (p.state === 'granted') useGeolocation();
      }).catch(function () { /* keep default */ });
    }
  }
  function selectResult(i) {
    var r = state.searchResults[i];
    if (!r) return;
    $('searchResults').hidden = true;
    $('searchInput').value = '';
    loadWeather(r);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
