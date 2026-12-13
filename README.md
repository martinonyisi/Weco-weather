# Weco Weather — Weather. Connected.

Live weather for Nigerian cities and worldwide: current conditions, hourly rain
probability, a real 7-day forecast, UV index, sunrise/sunset, and harmattan
dust & air quality. Free, no account, installable PWA, works offline with the
last saved forecast.

**Live:** https://weco.husli.online

## Version 2.1 (current)

Complete frontend rebuild:

- **Data:** [Open-Meteo](https://open-meteo.com) forecast + air-quality +
  geocoding APIs, called directly from the browser. No API key anywhere in
  the code. Weather data by Open-Meteo.com (CC BY 4.0); air quality is
  modelled data (CAMS), labelled as such in the UI.
- **Features:** current conditions (feels-like, humidity, wind + gusts, UV,
  pressure, visibility), next-24-hours strip with rain probability and mm,
  7-day forecast with real high/low, rain-outlook banner, forecast heads-up
  banners (thunderstorm / heavy rain / extreme heat / harmattan dust —
  clearly labelled forecast-based, with a link to NiMet for official
  warnings), city search, geolocation on tap, saved places (localStorage),
  Nigerian quick-pick cities, °C/°F toggle, dark/light Liquid Glass themes,
  shareable forecast card (PNG), offline cache with honest "saved forecast"
  labelling, refresh at most every 15 minutes.
- **Default place:** last viewed → Nsukka. Geolocation is only requested when
  you tap "My location" (or silently if permission was already granted).
- **PWA:** real 192/512/maskable/apple-touch icons generated from the WeCo
  logo, versioned service-worker cache (`weco-v3`), install button hidden
  after install and on iOS.
- **SEO:** canonical `https://weco.husli.online`, real 1200×630 OG image,
  JSON-LD, sitemap, robots, clean URLs (`/privacy`, `/terms`).

### What v2.0 removed

The old single-file app used a previous weather provider with a hardcoded
API key in public client code, a UV tile that never received data, a "~5-day" forecast labelled
7-day, 10-second polling, and a wrong-continent default city. All gone. **The exposed
key from the old app should still be rotated/revoked in that provider's
dashboard** —
removing it from the code does not un-publish it from git history.

## Structure

```
index.html            App shell
privacy.html          Privacy policy (/privacy)
terms.html            Terms of use (/terms)
css/style.css         Liquid Glass design system (dark/light)
js/logic.js           Pure logic: WMO codes, rain outlook, heads-ups, labels
js/app.js             UI, data fetching, search, favourites, share card
assets/               Icons + OG image (generated from the WeCo logo)
manifest.webmanifest  PWA manifest
sw.js                 Service worker (shell precache + API runtime cache)
vercel.json           Clean URLs + headers
sitemap.xml, robots.txt
```

No build step, no backend, no accounts. Deploy: static hosting (Vercel) with
clean URLs enabled.

## Honesty notes

- Heads-up banners are forecast-threshold guidance, **not** official
  warnings. Official Nigerian warnings: https://nimet.gov.ng
- Air quality / dust values are modelled (Open-Meteo / CAMS), not
  street-level sensor readings.
- If the weather service is unreachable, Weco shows the last saved forecast
  with its timestamp — never invented numbers.

## Developer

Martin Oluebubechukwu Onyisi, founder of Husli — https://founder.husli.online
Support: https://buymeamalt.com/@martony

## Licence

MIT (see LICENSE). Weather data © Open-Meteo.com, CC BY 4.0.
