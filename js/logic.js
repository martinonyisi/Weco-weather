/* Weco Weather v2.0 — pure logic (shared by browser + tests). No DOM, no fetch. */
(function (root) {
  'use strict';

  var WMO = {
    0: ['Clear sky', 'sun'], 1: ['Mainly clear', 'sun'], 2: ['Partly cloudy', 'cloud-sun'],
    3: ['Overcast', 'cloud'], 45: ['Fog', 'fog'], 48: ['Fog', 'fog'],
    51: ['Light drizzle', 'drizzle'], 53: ['Drizzle', 'drizzle'], 55: ['Dense drizzle', 'drizzle'],
    56: ['Freezing drizzle', 'drizzle'], 57: ['Freezing drizzle', 'drizzle'],
    61: ['Light rain', 'rain'], 63: ['Rain', 'rain'], 65: ['Heavy rain', 'rain'],
    66: ['Freezing rain', 'rain'], 67: ['Freezing rain', 'rain'],
    71: ['Light snow', 'snow'], 73: ['Snow', 'snow'], 75: ['Heavy snow', 'snow'], 77: ['Snow grains', 'snow'],
    80: ['Light showers', 'rain'], 81: ['Showers', 'rain'], 82: ['Violent showers', 'rain'],
    85: ['Snow showers', 'snow'], 86: ['Snow showers', 'snow'],
    95: ['Thunderstorm', 'thunder'], 96: ['Thunderstorm with hail', 'thunder'], 99: ['Thunderstorm with hail', 'thunder']
  };

  function wmoInfo(code, isDay) {
    var hit = WMO[code] || ['—', 'cloud'];
    var icon = hit[1];
    if (icon === 'sun' && isDay === 0) icon = 'moon';
    if (icon === 'cloud-sun' && isDay === 0) icon = 'cloud-moon';
    return { label: hit[0], icon: icon };
  }

  function isThunder(code) { return code === 95 || code === 96 || code === 99; }

  function fmtTemp(c, unit) {
    if (c == null || isNaN(c)) return '--°';
    var v = unit === 'F' ? c * 9 / 5 + 32 : c;
    return Math.round(v) + '°';
  }
  function fmtTempUnit(c, unit) {
    if (c == null || isNaN(c)) return '--';
    var v = unit === 'F' ? c * 9 / 5 + 32 : c;
    return Math.round(v) + '°' + unit;
  }

  function uvLabel(uv) {
    if (uv == null || isNaN(uv)) return '—';
    if (uv < 3) return 'Low';
    if (uv < 6) return 'Moderate';
    if (uv < 8) return 'High';
    if (uv < 11) return 'Very high';
    return 'Extreme';
  }

  function aqiLabel(aqi) {
    if (aqi == null || isNaN(aqi)) return { label: '—', note: '' };
    if (aqi <= 50) return { label: 'Good', note: 'Air is clean. Enjoy being outside.' };
    if (aqi <= 100) return { label: 'Moderate', note: 'Acceptable air. Very sensitive people may notice it.' };
    if (aqi <= 150) return { label: 'Unhealthy for sensitive groups', note: 'Children, older people and anyone with asthma should take it easy outdoors.' };
    if (aqi <= 200) return { label: 'Unhealthy', note: 'Harmattan dust is heavy. Consider a nose mask outdoors and keep windows shut.' };
    if (aqi <= 300) return { label: 'Very unhealthy', note: 'Thick dust haze. Avoid long outdoor exertion; mask up if you must go out.' };
    return { label: 'Hazardous', note: 'Dangerous dust levels. Stay indoors as much as you can.' };
  }

  function hourLabel(iso) {
    var h = parseInt(String(iso).slice(11, 13), 10);
    if (isNaN(h)) return '';
    var suffix = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ' ' + suffix;
  }

  /* Index of the hourly entry covering "now" (local time strings from API). */
  function nowIndex(hourlyTimes, currentIso) {
    if (!hourlyTimes || !hourlyTimes.length) return 0;
    var cur = String(currentIso || '').slice(0, 13);
    var idx = 0;
    for (var i = 0; i < hourlyTimes.length; i++) {
      if (String(hourlyTimes[i]).slice(0, 13) <= cur) idx = i;
      else break;
    }
    return idx;
  }

  /* Rain outlook for the next hours. Returns null when no rain signal worth a banner. */
  function rainOutlook(hourly, startIdx, currentPrecip) {
    if (!hourly || !hourly.time) return null;
    var probs = hourly.precipitation_probability || [];
    var mms = hourly.precipitation || [];
    if (currentPrecip != null && currentPrecip > 0) {
      return { kind: 'now', text: 'It is raining now (' + currentPrecip.toFixed(1) + ' mm in the last hour).' };
    }
    var windowH = 6;
    var firstLikely = -1, maxProb = 0, totalMm = 0;
    for (var i = startIdx; i < Math.min(startIdx + windowH, hourly.time.length); i++) {
      var p = probs[i] == null ? 0 : probs[i];
      if (p > maxProb) maxProb = p;
      totalMm += mms[i] || 0;
      if (firstLikely < 0 && (p >= 60 || (mms[i] || 0) >= 1)) firstLikely = i;
    }
    if (firstLikely >= 0) {
      var when = firstLikely === startIdx ? 'within the hour' : 'around ' + hourLabel(hourly.time[firstLikely]);
      return {
        kind: 'likely',
        text: 'Rain likely ' + when + ' — up to ' + Math.round(maxProb) + '% chance in the next 6 hours' +
          (totalMm >= 0.5 ? ', about ' + totalMm.toFixed(1) + ' mm expected.' : '.')
      };
    }
    if (maxProb >= 40) {
      return { kind: 'possible', text: 'Some chance of rain in the next 6 hours — up to ' + Math.round(maxProb) + '%. Keep an umbrella close.' };
    }
    return null;
  }

  /* Forecast-threshold heads-ups. Honest, labelled forecast-based by the UI. */
  function headsUps(forecast, air, startIdx) {
    var out = [];
    if (!forecast) return out;
    var hourly = forecast.hourly || {};
    var codes = hourly.weather_code || [];
    var mms = hourly.precipitation || [];
    var apparent = hourly.apparent_temperature || [];
    var i, end;

    end = Math.min(startIdx + 12, codes.length);
    for (i = startIdx; i < end; i++) {
      if (isThunder(codes[i])) {
        out.push({ type: 'thunder', text: 'Thunderstorms in the forecast around ' + hourLabel(hourly.time[i]) + '. Avoid open fields and tall trees when it hits.' });
        break;
      }
    }

    var rain24 = 0;
    end = Math.min(startIdx + 24, mms.length);
    for (i = startIdx; i < end; i++) rain24 += mms[i] || 0;
    if (rain24 >= 50) out.push({ type: 'heavy-rain', text: 'Very heavy rain forecast in the next 24 hours — about ' + Math.round(rain24) + ' mm. Watch for flooded roads and low-lying areas.' });
    else if (rain24 >= 20) out.push({ type: 'heavy-rain', text: 'Heavy rain forecast in the next 24 hours — about ' + Math.round(rain24) + ' mm. Plan journeys with flooding in mind.' });

    var maxApparent = null;
    end = Math.min(startIdx + 24, apparent.length);
    for (i = startIdx; i < end; i++) {
      if (apparent[i] != null && (maxApparent == null || apparent[i] > maxApparent)) maxApparent = apparent[i];
    }
    if (maxApparent != null && maxApparent >= 40) {
      out.push({ type: 'heat', text: 'Extreme heat ahead — it may feel like ' + Math.round(maxApparent) + '°C. Drink water often and avoid midday sun.' });
    }

    if (air && air.current) {
      var aqi = air.current.us_aqi, dust = air.current.dust;
      if ((aqi != null && aqi >= 200) || (dust != null && dust >= 200)) {
        out.push({ type: 'dust', text: 'Thick harmattan dust today (air quality index ' + Math.round(aqi) + '). Mask up outdoors, especially if you have asthma.' });
      } else if ((aqi != null && aqi >= 150) || (dust != null && dust >= 120)) {
        out.push({ type: 'dust', text: 'Heavy dust in the air today (air quality index ' + Math.round(aqi) + '). Sensitive people should limit time outdoors.' });
      }
    }
    return out;
  }

  function windCompass(deg) {
    if (deg == null || isNaN(deg)) return '';
    var dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(deg / 45) % 8];
  }

  var api = {
    wmoInfo: wmoInfo, isThunder: isThunder, fmtTemp: fmtTemp, fmtTempUnit: fmtTempUnit,
    uvLabel: uvLabel, aqiLabel: aqiLabel, hourLabel: hourLabel, nowIndex: nowIndex,
    rainOutlook: rainOutlook, headsUps: headsUps, windCompass: windCompass
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.WecoLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
