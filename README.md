# Weather Quest

Open index.html with an internet connection. The first screen shows local conditions. Select the place name for search, location and units. Scroll the hourly ribbon sideways. Choose USA for ten city shortcuts and Radar for the geographic map. The radar slider pauses playback. Press Play to resume. The menu opens the extended outlook, Storm Center, Almanac and TV channel. Left and right cycle through Quest screens. Escape returns to Local.

Direct links accept `?view=local`, `?view=usa`, `?view=radar`, `?view=storm`, `?view=days`, `?view=history` or `?view=tv`. Cast receivers stay in TV mode. Use the Quest button to leave the TV dashboard on the main screen. Audio is opt-in for new installations and unavailable when opened as a local file.

The USA illustration is decorative. City tiles use Open-Meteo coordinates, refresh every 15 minutes while open and save the selected city on this device. The riverfront is a shared La Crosse theme, with matching daytime, sunset, night, storm and winter artwork. Local uses weather codes, day/night, wind and modeled snow depth to select the scene. Effects stop when forecast retrieval is more than 20 minutes old. Reduced motion freezes the animation. Choose Weather scenes from the menu or use `?view=scenes` for 14 illustrative previews. Select Back to live to return to actual conditions. Preview choices never change the selected location or alert feed. The artwork does not represent road conditions, visibility or snow accumulation. Local uses Open-Meteo model conditions or the NWS fallback. TV mode also blends nearby stations, so the temperatures can differ. The almanac compares with Open-Meteo archive estimates 365 days earlier. The NWS banner tracks the selected US location only. Use additional warning sources.

Run `node tools/check-sky.mjs` to check day, night, precipitation, preview and stale-data behavior.

The build embeds the artwork and Pixelify Sans (OFL, see art/LICENSE). Source files for the new interface live in src/quest.* and use the existing weather channel data and radar player.

## TV channel

A full-screen weather channel for a TV: live radar loop, rotating conditions and forecast, and a scrolling ticker.
Everything is in `index.html`. It needs internet, but no accounts or keys.

## Put it on a screen

- **TV's own browser:** open `https://jordanclark1985.github.io/weather-channel/?view=tv`, then bookmark it.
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
| T | Ticker options |
| C | County temperatures on or off |
| F | Full screen |

## Phone

Swipe left or right to move between USA, Local, Radar, Extended forecast, Storm center and Almanac; the dots show which
one is open. On the TV channel a swipe changes the panel, and in Weather scenes the preview. The hourly ribbon and radar slider keep their own sideways drag.

Upright, the page is laid out for reading. Sideways, it shows the full TV picture, so mirroring the phone's screen fills
a TV. **TV view** goes full screen and turns it for you where the phone allows it. "Add to Home screen" installs it
with its own icon (`app.webmanifest`).

## Casting

**Cast to TV** appears on Android phones and in desktop Chrome when a Chromecast or Google TV is on the same Wi-Fi. The TV
runs the page itself; the phone sends its location, units and ticker choices. It needs an application id from the
[Google Cast developer console](https://cast.google.com/publish): add a Custom Receiver with the URL
`https://jordanclark1985.github.io/weather-channel/?cast=1`, then set `CAST_ID` in `src/app.js` and rebuild. Until the
app is published there, it only works on TVs registered in the console. iPhone browsers cannot cast.

## Look

The 80s sci-fi colors live in `src/theme.css` and the variables at the top of `src/style.css` and `src/quest.css`. The live weather
scenes keep their original colors. The USA map uses `art/usa-neon.webp`, recolored from `art/usa.webp`. Radar rain colors stay standard.

## Ticker

After any alerts, items run in random order, reshuffled each pass. The text is moved by the browser's graphics layer, not by script, so it keeps gliding while the page is busy.

The **Ticker** button chooses what scrolls along the bottom and adds your own messages, which stay on that screen.
Headlines come straight from beer and whiskey sites every 30 minutes (`news` in `src/fun.js`); jokes and facts are in
the same file. Severe weather warnings push everything but the weather off the ticker. Whiskey prices are what Iowa
stores pay the state per 750 ml bottle, so shelf prices are higher. They are a snapshot: run `python3 tools/prices.py`
and rebuild to refresh them.

## Music

Put song files (mp3, m4a, ogg or wav) in the `music` folder. With music enabled, the page plays them in name order on a loop, with nothing
on screen, and checks for new songs every 10 minutes. Everything in that folder is public. Browsers block sound on a
freshly opened page until something is pressed; after one press it also survives page reloads. The **Music off** button
turns it off on that screen.

## Where the data comes from

| What | Source | Refresh |
|---|---|---|
| Radar, lower 48 states | NOAA NEXRAD via Iowa Environmental Mesonet | 30 sec check, new scan every 5 min |
| Radar, elsewhere | RainViewer (personal and educational use only) | 30 sec check, new scan every 10 min |
| Future radar, lower 48, 48 hours ahead | NOAA HRRR model via Iowa Environmental Mesonet | 10 min check, new run hourly |
| Forecast, 16 days ahead | Open-Meteo (free for non-commercial use) | 5 min |
| City temperatures | Open-Meteo | 15 min |
| Written forecast, US | National Weather Service | 10 min |
| Backup forecast, US, 7 days | National Weather Service | when Open-Meteo fails |
| Home box: snow, rain, ice, gusts, clouds, thunder, US | National Weather Service, 2.5 km grid | 10 min |
| Measured near you: road sensors, airports, snowfall observers, US | State DOTs and NWS via Iowa Environmental Mesonet | 10 min |
| Beer and whiskey headlines | The Full Pint, PorchDrinking, Brewers Association, CraftBeer.com, The Whiskey Wash, Fred Minnick | 30 min |
| NFL scores | ESPN scoreboard feed (public but undocumented, so it may change) | 30 sec during games, otherwise 10 min |
| On this day | Wikipedia (CC BY-SA) | daily |
| Whiskey prices | Iowa Data Hub, Iowa Liquor Products | with each build |
| County temperatures, US only | Airports and state road sensors via Iowa Environmental Mesonet, carried to the present by half their last hour's trend and blended from the nearest four; arrows compare with 3 hours earlier | recalculated every minute, new readings every 2 to 6 min |
| Alerts, US only | National Weather Service | 1 min |

Radar and map code: Leaflet (BSD-2-Clause). Typeface: Barlow (OFL). City list: GeoNames (CC BY 4.0).

Don't rely on this as your only source of severe weather warnings.

## How the radar moves

Radar scans arrive about every 5 minutes. `src/radar.js` turns the images back into radar strength, measures how storms
moved between scans, and fills the time in between by sliding them along that path. Movement between scans is estimated.

## Changing it

Screens that are open check `version.json` every 2 minutes. When a new build is published they load it in a hidden frame, then fade over to it
once its radar and weather are ready; the page itself never reloads.


Edit the files in `src/`, not `index.html`, then rebuild:

    npm i --prefix /tmp/wx leaflet@1.9.4 all-the-cities us-atlas world-atlas topojson-client topojson-simplify @fontsource/barlow-semi-condensed
    node build.mjs /tmp/wx
