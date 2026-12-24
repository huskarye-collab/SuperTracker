/**
 * SuperTracker multi-network live aircraft proxy.
 * Public community feeds: adsb.lol + ADSB One (ADSBExchange-compatible format).
 * Optional licensed ADS-B Exchange feed: set ADSBX_API_KEY as a Worker secret.
 * A secret is never exposed to the browser.
 */
const CORS={
  "Access-Control-Allow-Origin":"*",
  "Access-Control-Allow-Methods":"GET, OPTIONS",
  "Access-Control-Allow-Headers":"Content-Type",
  "Cache-Control":"no-store"
};
const json=(body,status=200)=>Response.json(body,{status,headers:CORS});
const clean=(a)=>({
  hex:String(a.hex||"").trim().toLowerCase(),
  flight:String(a.flight||a.callsign||"").trim(),
  r:a.r||a.reg||"",
  t:a.t||a.type||"",
  lat:Number(a.lat),lon:Number(a.lon),
  alt_baro:a.alt_baro??a.alt??null,
  gs:a.gs??a.gspeed??null,
  track:a.track??null,
  baro_rate:a.baro_rate??a.geom_rate??null,
  seen:a.seen_pos??a.seen??null,
  squawk:a.squawk||"",
  category:a.category||"",
  source:a._source||"community ADS-B"
});
async function getJSON(url,headers={}){
  const r=await fetch(url,{headers:{Accept:"application/json",...headers},signal:AbortSignal.timeout(8500)});
  if(!r.ok)throw new Error("HTTP "+r.status);
  return r.json();
}
export default{
 async fetch(request,env){
  const u=new URL(request.url);
  if(request.method==="OPTIONS")return new Response(null,{headers:CORS});
  if(request.method!=="GET")return json({error:"Method not allowed"},405);
  if(u.pathname==="/health")return json({ok:true,service:"SuperTracker multi-network ADS-B proxy",providers:["adsb.lol","ADSB One",...(env.ADSBX_API_KEY?["ADSB Exchange"]:[])],adsbxConfigured:Boolean(env.ADSBX_API_KEY)});
  const lat=Number(u.searchParams.get("lat")??40.4),lon=Number(u.searchParams.get("lon")??49.8),dist=Number(u.searchParams.get("dist")??150);
  if(!Number.isFinite(lat)||lat < -90||lat > 90||!Number.isFinite(lon)||lon < -180||lon > 180||!Number.isFinite(dist)||dist < 1||dist > 250)return json({error:"Invalid coordinates or radius (1–250 NM)."},400);
  if(u.pathname==="/route"){
   const cs=(u.searchParams.get("callsign")||"").trim().toUpperCase();
   if(!/^[A-Z0-9]{2,12}$/.test(cs))return json({error:"Invalid callsign"},400);
   try{return json(await getJSON("https://api.adsbdb.com/v0/callsign/"+encodeURIComponent(cs)));}
   catch(e){return json({error:"Route lookup unavailable"},502);}
  }
  const urls=[
   ["adsb.lol","https://api.adsb.lol/v2/point/"+lat.toFixed(3)+"/"+lon.toFixed(3)+"/"+Math.round(dist)],
   ["ADSB One","https://api.adsb.one/v2/point/"+lat.toFixed(3)+"/"+lon.toFixed(3)+"/"+Math.round(dist)]
  ];
  const jobs=urls.map(async ([name,url])=>{
    const data=await getJSON(url,{"User-Agent":"SuperTracker/2.0"});
    return {name,aircraft:(data.ac||data.aircraft||[]).map(a=>({...a,_source:name}))};
  });
  if(env.ADSBX_API_KEY){
    const url="https://gateway.adsbexchange.com/api/aircraft/v2/lat/"+lat.toFixed(4)+"/lon/"+lon.toFixed(4)+"/dist/"+Math.round(dist);
    jobs.push((async()=>{const data=await getJSON(url,{"api-auth":env.ADSBX_API_KEY,"Accept-Encoding":"gzip"});return{name:"ADSB Exchange",aircraft:(data.ac||[]).map(a=>({...a,_source:"ADSB Exchange"}))};})());
  }
  const results=await Promise.allSettled(jobs);
  const merged=new Map(),active=[];
  for(let i=0;i<results.length;i++){
    const r=results[i];
    if(r.status!=="fulfilled")continue;
    active.push(r.value.name);
    for(const raw of r.value.aircraft){
      const a=clean(raw);
      if(!a.hex||!Number.isFinite(a.lat)||!Number.isFinite(a.lon)||a.lat < -90||a.lat > 90||a.lon < -180||a.lon > 180)continue;
      const old=merged.get(a.hex);
      if(!old||Number(a.seen??999)<Number(old.seen??999))merged.set(a.hex,a);
    }
  }
  const aircraft=[...merged.values()];
  if(!active.length)return json({error:"All live aircraft sources are unavailable. Check provider status and try again.",providers:results.map((r,i)=>({name:urls[i]?.[0]||"ADSB Exchange",ok:r.status==="fulfilled",error:r.status==="rejected"?String(r.reason):undefined}))},502);
  return json({ac:aircraft,total:aircraft.length,source:"Community ADS-B network aggregator",sources:active,partial:active.length<jobs.length,updated:Date.now()});
 }
};