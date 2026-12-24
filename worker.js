/**
 * SuperTracker multi-network live aircraft proxy.
 * Primary public sources: adsb.fi + ADSB One.
 * Optional keyed sources: Airplanes.live + ADS-B Exchange.
 * adsb.lol is a fallback when both primary public sources fail, to respect its
 * published 500-request/day no-key limit. Secrets stay on the Worker.
 */
const CORS={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Methods":"GET, OPTIONS",
  "Access-Control-Allow-Headers":"Content-Type",
  "Cache-Control":"no-store"
};
const json=(body,status=200)=>Response.json(body,{status,headers:CORS});
const clean=(a,source)=>({
  hex:String(a.hex||a.icao24||"").trim().toLowerCase(),
  flight:String(a.flight||a.callsign||"").trim(),
  r:a.r||a.reg||a.registration||"",
  t:a.t||a.type||a.icao_type||"",
  lat:Number(a.lat??a.latitude),
  lon:Number(a.lon??a.longitude),
  alt_baro:a.alt_baro??a.alt??a.altitude??null,
  gs:a.gs??a.gspeed??a.velocity??null,
  track:a.track??a.heading??null,
  baro_rate:a.baro_rate??a.geom_rate??a.vertical_rate??null,
  seen:a.seen_pos??a.seen??null,
  squawk:a.squawk||"",
  category:a.category||"",
  source
});
async function getJSON(url,headers={}){
  const r=await fetch(url,{headers:{Accept:"application/json",...headers},signal:AbortSignal.timeout(8500)});
  if(!r.ok)throw new Error("HTTP "+r.status);
  return r.json();
}
function aircraftFrom(data){
  if(Array.isArray(data.ac))return data.ac;
  if(Array.isArray(data.aircraft))return data.aircraft;
  return [];
}
export default{
 async fetch(request,env){
  const u=new URL(request.url);
  if(request.method==="OPTIONS")return new Response(null,{headers:CORS});
  if(request.method!=="GET")return json({error:"Method not allowed"},405);
  const providers=["adsb.fi","ADSB One",...(env.AIRPLANES_LIVE_API_KEY?["Airplanes.live"]:[]),...(env.ADSBX_API_KEY?["ADSB Exchange"]:[]),"adsb.lol (fallback)"];
  if(u.pathname==="/health")return json({
    ok:true,
    service:"SuperTracker multi-network ADS-B proxy",
    providers,
    optionalKeys:{airplanesLive:Boolean(env.AIRPLANES_LIVE_API_KEY),adsbExchange:Boolean(env.ADSBX_API_KEY)}
  });
  const lat=Number(u.searchParams.get("lat")??40.4),lon=Number(u.searchParams.get("lon")??49.8),dist=Number(u.searchParams.get("dist")??150);
  if(!Number.isFinite(lat)||lat < -90||lat > 90||!Number.isFinite(lon)||lon < -180||lon > 180||!Number.isFinite(dist)||dist < 1||dist > 250)return json({error:"Invalid coordinates or radius (1–250 NM)."},400);
  if(u.pathname==="/route"){
   const cs=(u.searchParams.get("callsign")||"").trim().toUpperCase();
   if(!/^[A-Z0-9]{2,12}$/.test(cs))return json({error:"Invalid callsign"},400);
   try{return json(await getJSON("https://api.adsbdb.com/v0/callsign/"+encodeURIComponent(cs)));}
   catch(e){return json({error:"Route lookup unavailable"},502);}
  }
  const point=lat.toFixed(3)+"/"+lon.toFixed(3);
  const primary=[
   ["adsb.fi","https://opendata.adsb.fi/api/v3/lat/"+point.replace("/","/lon/")+"/dist/"+Math.round(dist),{}],
   ["ADSB One","https://api.adsb.one/v2/point/"+point+"/"+Math.round(dist),{}]
  ];
  if(env.AIRPLANES_LIVE_API_KEY)primary.push(["Airplanes.live","https://api.airplanes.live/v2/point/"+point+"/"+Math.round(dist),{"X-API-Key":env.AIRPLANES_LIVE_API_KEY}]);
  if(env.ADSBX_API_KEY)primary.push(["ADSB Exchange","https://gateway.adsbexchange.com/api/aircraft/v2/lat/"+lat.toFixed(4)+"/lon/"+lon.toFixed(4)+"/dist/"+Math.round(dist),{"api-auth":env.ADSBX_API_KEY}]);
  const query=async([name,url,headers])=>{
    const data=await getJSON(url,headers);
    return {name,aircraft:aircraftFrom(data).map(a=>clean(a,name))};
  };
  let results=await Promise.allSettled(primary.map(query));
  let active=results.filter(r=>r.status==="fulfilled").map(r=>r.value.name);
  // adsb.lol has a published 500/day no-key allowance, so use it only as failover.
  if(active.length===0){
    const fallback=await Promise.allSettled([query(["adsb.lol","https://api.adsb.lol/v2/point/"+point+"/"+Math.round(dist),{}])]);
    results=results.concat(fallback);
    active=fallback.filter(r=>r.status==="fulfilled").map(r=>r.value.name);
  }
  const merged=new Map();
  for(const result of results){
    if(result.status!=="fulfilled")continue;
    for(const a of result.value.aircraft){
      if(!a.hex||!Number.isFinite(a.lat)||!Number.isFinite(a.lon)||a.lat < -90||a.lat > 90||a.lon < -180||a.lon > 180)continue;
      const old=merged.get(a.hex);
      if(!old||Number(a.seen??999)<Number(old.seen??999))merged.set(a.hex,a);
    }
  }
  const aircraft=[...merged.values()];
  if(!active.length)return json({
    error:"All live aircraft sources are unavailable. Check provider status and try again.",
    providers:results.map((r,i)=>({name:primary[i]?.[0]||"adsb.lol",ok:r.status==="fulfilled",error:r.status==="rejected"?String(r.reason):undefined}))
  },502);
  return json({
    ac:aircraft,total:aircraft.length,
    source:"Independent community ADS-B network aggregator",
    sources:active,partial:active.length<primary.length,
    attribution:["adsb.fi","ADSB One","Airplanes.live","ADSB Exchange","adsb.lol"],
    updated:Date.now()
  });
 }
};