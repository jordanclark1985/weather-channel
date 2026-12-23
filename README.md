# Local Weather Channel

A full-screen weather channel for a TV: live radar loop, rotating conditions and forecast, and a scrolling ticker.
Everything is in `index.html`. It needs internet, but no accounts or keys.

## Put it on a screen

- **TV's own browser:** open `https://jordanclark1985.github.io/weather-channel/`, then bookmark it.
- **Computer connected to the TV:** open `index.html` in a browser, choose your location, press `F` for full screen.
- **Without GitHub Pages:** in this folder on a computer, run `python3 -m http.server 8000`, then open
  `http://<that computer's IP address>:8000` on the TV. The computer has to stay on.

It starts on La Crescent, MN. Change the location on screen and that screen remembers it.
Opening `index.html?lat=43.828&lon=-91.304&name=La Crescent` once also saves that exact spot on the screen.
`index.html?q=64108` uses a ZIP code or city for that link only.
Options: `&zoom=7` (5 wide to 10 close), `&units=metric`.

| Key or remote | Does |
|---|---|
| Left / Right | Change panel |
| Up / Down | Zoom radar |
| Enter or L | Change location |
| F | Full screen |

## Music

The page plays one long YouTube video on a loop and remembers its place. Browsers block sound on a freshly opened page
until something is pressed, so it starts muted and the first press of any button turns the sound on. After that the
sound comes back by itself when the page reloads. **Close music** turns it off on that screen. While music is playing,
page reloads wait until 4 AM. To change the video, edit `VIDEO` in `src/app.js`. YouTube requires the player to stay
visible, uncovered and at least 200 by 200 pixels.

## Where the data comes from

| What | Source | Refresh |
|---|---|---|
| Radar, lower 48 states | NOAA NEXRAD via Iowa Environmental Mesonet | 2 min check, new scan every 5 |
| Radar, elsewhere | RainViewer (personal and educational use only) | 2 min check, new scan every 10 |
| Future radar, lower 48, 48 hours ahead | NOAA HRRR model via Iowa Environmental Mesonet | 10 min check, new run hourly |
| Forecast, 16 days ahead | Open-Meteo (free for non-commercial use) | 5 min |
| City temperatures | Open-Meteo | 15 min |
| Written forecast, US | National Weather Service | 10 min |
| Backup forecast, US, 7 days | National Weather Service | when Open-Meteo fails |
| Home box: snow, rain, ice, gusts, clouds, thunder, US | National Weather Service, 2.5 km grid | 10 min |
| Alerts, US only | National Weather Service | 1 min |

Radar and map code: Leaflet (BSD-2-Clause). Typeface: Barlow (OFL). City list: GeoNames (CC BY 4.0).

Don't rely on this as your only source of severe weather warnings.

## How the radar moves

Radar scans arrive about every 5 minutes. `src/radar.js` turns the images back into radar strength, measures how storms
moved between scans, and fills the time in between by sliding them along that path. Movement between scans is estimated.

## Changing it

Screens that are open check `version.json` every 2 minutes and reload themselves when a new build is published.


Edit the files in `src/`, not `index.html`, then rebuild:

    npm i --prefix /tmp/wx leaflet@1.9.4 all-the-cities us-atlas world-atlas topojson-client topojson-simplify @fontsource/barlow-semi-condensed
    node build.mjs /tmp/wx
