'use strict';
// Administrative levels differ by country. Keep the provider's named locality as a fallback.
function describeLocation(result){
 const clean=s=>typeof s==='string'?s.trim():'';
 const cityName=clean(result.city)||clean(result.locality);
 const admin=(result.localityInfo?.administrative||[]).filter(p=>p&&clean(p.name));
 const different=p=>![cityName,clean(result.countryName),clean(result.principalSubdivision)].includes(clean(p.name));
 const china=result.countryCode==='CN';
 const coded=china?admin.find(p=>{const code=String(p.chinaAdminCode||'').replace(/\D/g,'');return code.length===6&&code.slice(-2)!=='00'}):null;
 const county=coded || admin.find(p=>different(p)&&Number(p.adminLevel)===6) || admin.find(p=>different(p)&&Number(p.adminLevel)===8);
 const locality=clean(result.locality);
 const district=clean(county?.name)||(locality!==cityName?locality:'');
 const sublocality=locality&&locality!==district&&locality!==cityName?locality:'';
 return {name:cityName||district||'当前位置',district,sublocality,country:clean(result.countryName),admin1:clean(result.principalSubdivision)};
}
function locationLabel(place){return [...new Set([place.name,place.district].filter(Boolean))].join(' · ')}

function cachedPositionName(lat,lon){
 const rows=store.get('sky-location-names-v8',[]);
 const hit=rows.find(c=>Date.now()-c.savedAt<7*86400000&&Places.distance(c,{latitude:lat,longitude:lon})<=.25);
 return hit?{...hit,cached:true}:null;
}
function savePositionName(detail,lat,lon){
 if(detail.approximate)return;
 const rows=store.get('sky-location-names-v8',[]).filter(c=>Date.now()-c.savedAt<7*86400000&&Places.distance(c,{latitude:lat,longitude:lon})>.25);
 store.set('sky-location-names-v8',[{...detail,latitude:lat,longitude:lon,savedAt:Date.now()},...rows].slice(0,20));
}
async function resolvePositionName(lat,lon){
 const cached=cachedPositionName(lat,lon);if(cached)return cached;
 let nearby=null;
 if(embedded){
  try {const d=await api('reverse',{latitude:lat,longitude:lon});if(d.name&&!d.approximate){savePositionName(d,lat,lon);return d}nearby=d}
  catch{} // Older servers can still fall back to browser geocoding and the bundled index.
 }
 try {
  const r=await fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?'+new URLSearchParams({latitude:lat,longitude:lon,localityLanguage:'zh'}),{signal:AbortSignal.timeout(4500)});
  if(!r.ok)throw Error();const j=await r.json();if(j.lookupSource&&j.lookupSource!=='coordinates')throw Error();
  const d=describeLocation(j);if(!d.name||d.name==='当前位置')throw Error();d.source='BigDataCloud';d.approximate=false;savePositionName(d,lat,lon);return d;
 }catch{}
 // The standalone page also works when external geocoding is blocked.
 if(nearby?.name)return nearby;
 const local=await Places.nearest(lat,lon);if(local)return local;
 throw Error('地点名称暂不可用');
}
