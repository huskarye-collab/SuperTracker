# SuperTracker

A responsive flight-tracking interface with satellite and street maps, aircraft search, filters, live aircraft detail cards, favourites, follow mode, silent animated controls, and a 3D globe view.

## Publish the website
1. Open GitHub repository Settings → Pages.
2. Set Source to GitHub Actions.
3. Wait for the workflow in Actions to finish successfully.

## Enable live ADS-B data
The browser cannot call adsb.lol directly because its API does not provide browser CORS headers. This repository includes worker.js, a small Cloudflare Worker proxy.

1. In Cloudflare, create a Worker and paste the contents of worker.js.
2. Deploy it. Cloudflare will show a workers.dev URL.
3. Open SuperTracker, select the gear icon, and paste the Worker URL into Live ADS-B connection.
4. Select Save & connect.

The Worker queries aircraft near the current map centre (up to 250 nautical miles). The page refreshes about every 15 seconds. Public community feeds may have outages, incomplete coverage, or usage limits.

## Data accuracy and limitations
- Live positions, callsigns, ICAO hex, registration/type (when broadcast), barometric altitude, ground speed, track and vertical rate come from adsb.lol.
- ADS-B does not reliably include airline names, origin/destination, true airspeed, or Mach. Those are not invented.
- Mach remains unavailable unless valid true airspeed and local speed-of-sound data are supplied.
- Without a Worker URL, the page shows clearly identified demo aircraft.
- ATC audio requires a separate authorized provider and is not connected.
- Weather overlays, flight history/playback, and live alert events require separate data sources/services.

## Attribution
Live aircraft data source: adsb.lol community ADS-B data, under the Open Database License (ODbL 1.0). https://adsb.lol/ and https://opendatacommons.org/licenses/odbl/1-0/
SuperTracker is independent and is not affiliated with FlightRadar24 or adsb.lol.

## Security
No private API credentials are needed in this Worker. Never publish secret API keys in this repository.
