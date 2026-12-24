/**
 * SuperTracker live ADS-B proxy for Cloudflare Workers.
 * Upstream: adsb.lol community ADS-B API (ODbL 1.0).
 * Deploy this file as a Worker, then paste its workers.dev URL
 * into SuperTracker → Settings (gear icon).
 */
const UPSTREAM = "https://api.adsb.lol";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "public, max-age=8"
};
export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (request.method !== "GET") return new Response("Method not allowed", { status: 405, headers: CORS });
    const lat = Number(url.searchParams.get("lat") || 40.4);
    const lon = Number(url.searchParams.get("lon") || 49.8);
    const dist = Number(url.searchParams.get("dist") || 150);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 ||
        !Number.isFinite(lon) || lon < -180 || lon > 180 ||
        !Number.isFinite(dist) || dist < 1 || dist > 250) {
      return Response.json({ error: "Invalid coordinates or radius (1–250 NM)." }, { status: 400, headers: CORS });
    }
    const endpoint = UPSTREAM + "/v2/point/" + lat.toFixed(3) + "/" + lon.toFixed(3) + "/" + Math.round(dist);
    try {
      const upstream = await fetch(endpoint, {
        headers: { "Accept": "application/json", "User-Agent": "SuperTracker/1.0" },
        cf: { cacheTtl: 8, cacheEverything: true }
      });
      const body = await upstream.text();
      return new Response(body, {
        status: upstream.status,
        headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" }
      });
    } catch (error) {
      return Response.json({ error: "ADS-B upstream unavailable", detail: String(error) }, { status: 502, headers: CORS });
    }
  }
};