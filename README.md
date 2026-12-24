# SuperTracker

A browser-based satellite flight-map prototype.

## Open locally
Open `index.html` in a modern browser with an internet connection.

## Publish with GitHub Pages
1. Open repository Settings → Pages.
2. Under Build and deployment, choose Deploy from a branch.
3. Select `main` and `/(root)`, then Save.
4. Wait for GitHub Pages to publish the site.

## Current status
- Satellite map and sample aircraft markers are included.
- Search works for the sample callsigns, registrations, airlines and aircraft types.
- Aircraft details, follow view, sample trails, and silent animated controls are included.
- Aircraft shown are DEMO SAMPLE DATA, not live aircraft positions.
- Live ADS-B/FR24 data, live ATC audio, weather overlays and a true 3D globe are not connected.
- Mach and airspeed are intentionally shown as unavailable until valid airspeed data is supplied.

Keep any future API credentials on a secure server-side proxy (for example, a Cloudflare Worker). Never put secret keys in this public HTML file.
