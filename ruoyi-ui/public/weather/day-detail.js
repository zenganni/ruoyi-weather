'use strict';
let selectedDay='',dayVersion=0,dayPayload=null,dayMode='actual',dayLocation='',dayPoints=[];
const dayDialog=$('dayDialog');
function closeDay(){++dayVersion;dayDialog.close()}
$('closeDay').onclick=closeDay;
dayDialog.addEventListener('cancel',()=>{++dayVersion});
dayDialog.addEventListener('click',e=>{if(e.target===dayDialog)closeDay()});
document.addEventListener('city-change',e=>{
 const key=e.detail.latitude+','+e.detail.longitude;
 if(dayLocation && key!==dayLocation && dayDialog.open)closeDay();
});
function dayLabel(date){return new Date(date+'T12:00:00').toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'})}
function renderDayDates(){
 const all=data?.daily?.time||[];
 const dates=all.includes(selectedDay)?all:Array.from({length:7},(_,i)=>addDate(selectedDay,i-3)).filter(d=>d>='1940-01-01'&&d<=addDate(today(),15));
 $('dayDates').replaceChildren(...dates.map(date=>{
  const b=document.createElement('button');b.className=(date===selectedDay?'selected ':'')+(date===today()?'today':'');
  b.setAttribute('aria-pressed',String(date===selectedDay));b.setAttribute('aria-label',dayLabel(date));
  const day=new Date(date+'T12:00:00');
  const top=document.createElement('span');top.textContent=day.toLocaleDateString('zh-CN',{weekday:'narrow'});
  const number=document.createElement('b');number.textContent=day.getDate();b.append(top,number);
  b.onclick=()=>openDay(date);return b;
 }));
 $('dayDates').querySelector('.selected')?.scrollIntoView({block:'nearest',inline:'center'});
}
async function openDay(date){
 selectedDay=date;dayMode='actual';dayPayload=null;const version=++dayVersion;
 dayLocation=city.latitude+','+city.longitude;
 if(!dayDialog.open)dayDialog.showModal();
 $('dayCity').textContent=locationLabel(city);$('dayTitle').textContent=dayLabel(date);renderDayDates();
 $('dayBody').innerHTML='<div class="day-empty">正在读取当天的逐小时天气…</div>';
 try{
  const h=data?.hourly;
  let payload=data;
  if(!h?.time?.some(t=>t.startsWith(date)) || !h.apparent_temperature || !h.weather_code)
   payload=await api('forecast',{latitude:city.latitude,longitude:city.longitude,timezone:city.timezone||'auto',date});
  if(version!==dayVersion||!dayDialog.open)return;
  dayPayload=payload;renderDayBody();
 }catch(e){
  if(version!==dayVersion||!dayDialog.open)return;
  $('dayBody').replaceChildren();const message=document.createElement('p');message.className='day-empty';message.textContent=errorText(e);
  const retry=document.createElement('button');retry.className='day-retry';retry.textContent='重新加载';retry.onclick=()=>openDay(selectedDay);
  $('dayBody').append(message,retry);
 }
}
function selectedHours(){
 const h=dayPayload?.hourly||{};
 return (h.time||[]).flatMap((time,i)=>time.startsWith(selectedDay)?[{
  time,hour:time.slice(11,16),temperature:h.temperature_2m?.[i],feels:h.apparent_temperature?.[i],
  code:h.weather_code?.[i],probability:h.precipitation_probability?.[i],rain:h.precipitation?.[i]
 }]:[]);
}
// Monotone cubic interpolation keeps the curve within the provided hourly extrema.
function curvePath(points){
 if(!points.length)return '';
 let path='M'+points[0].join(',');
 if(points.length===1)return path;
 const slopes=points.slice(1).map((p,i)=>(p[1]-points[i][1])/(p[0]-points[i][0]));
 const tangent=points.map((_,i)=>{
  if(!i)return slopes[0];if(i===points.length-1)return slopes.at(-1);
  const a=slopes[i-1],b=slopes[i];return a*b<=0?0:2*a*b/(a+b);
 });
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],d=(b[0]-a[0])/3;
  path+=' C'+[a[0]+d,a[1]+tangent[i-1]*d,b[0]-d,b[1]-tangent[i]*d,...b].join(',');
 }
 return path;
}
function dayGlyph(code,hour){
 if(code==null)return '<span aria-hidden="true">—</span>';
 const daily=dayPayload?.daily,index=daily?.time?.indexOf(selectedDay)??-1;
 const dawn=daily?.sunrise?.[index]?.slice(11,16),dusk=daily?.sunset?.[index]?.slice(11,16);
 const night=hour && dawn && dusk && (hour<dawn || hour>=dusk);
 let shape='';
 if(code===0 && night)shape='<path d="M18.8 15.8A8 8 0 0 1 8.2 5.2a8.4 8.4 0 1 0 10.6 10.6Z"/>';
 else if(code===0)shape='<circle cx="12" cy="12" r="4.7"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4" fill="none" stroke="currentColor" stroke-width="1.7"/>';
 else{
  if(code<3)shape+='<circle cx="16.5" cy="7.5" r="4.2" opacity=".65"/>';
  shape+='<path d="M6 18a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.4-1A5 5 0 1 1 18 18Z"/>';
  if(code>=95)shape+='<path d="m12 16-3 5h3l-1 3 6-6h-4l1-2Z" stroke="var(--day-surface)" stroke-width=".7"/>';
  else if(code>=51&&code<=67||code>=80&&code<=82)shape+='<path d="m7 20-1 2m6-2-1 2m6-2-1 2" fill="none" stroke="currentColor" stroke-width="1.8"/>';
  else if(code>=71&&code<=77||code>=85&&code<=86)shape+='<circle cx="7" cy="21" r="1"/><circle cx="12" cy="22" r="1"/><circle cx="17" cy="21" r="1"/>';
 }
 return '<svg class="day-glyph" viewBox="0 0 24 26" aria-hidden="true" fill="currentColor">'+shape+'</svg>';
}
function tempChart(points,field){
 const values=points.map(p=>p[field]).filter(v=>Number.isFinite(v));
 if(values.length<2)return '<div class="day-empty">当天的这项逐小时数据暂不可用</div>';
 const low=Math.min(...values),high=Math.max(...values);
 const step=Math.max(2,Math.ceil((high-low+6)/7));
 const bottom=Math.floor((low-3)/step)*step,top=Math.ceil((high+3)/step)*step;
 const x=i=>12+i/23*648,y=v=>317-(v-bottom)/(top-bottom)*250;
 const valid=points.flatMap((p,i)=>Number.isFinite(p[field])?[[Number(p.hour.slice(0,2)),p[field]]]:[]);
 const runs=[];for(const p of valid){if(!runs.length||p[0]!==runs.at(-1).at(-1)[0]+1)runs.push([]);runs.at(-1).push(p);}
 let grid='';for(let v=bottom;v<=top;v+=step)grid+='<path d="M12 '+y(v)+'H660"/><text x="670" y="'+(y(v)+5)+'">'+temp(v)+'°</text>';
 for(const h of [0,6,12,18,23])grid+='<path class="vertical" d="M'+x(h)+' 67V317"/>';
 const paths=runs.filter(r=>r.length>=2).map(r=>{
  const coords=r.map(([i,v])=>[x(i),y(v)]),line=curvePath(coords);
  return '<path class="temp-fill" d="'+line+' L'+coords.at(-1)[0]+',317 L'+coords[0][0]+',317Z" fill="url(#temperatureArea)"/><path class="temp-curve" d="'+line+'" stroke="url(#temperatureStroke)"/>';
 }).join('');
 const extrema=[{value:low,label:'最低'},{value:high,label:'最高'}].map(({value,label},i)=>{
  const match=valid.find(p=>p[1]===value),px=x(match[0]),py=y(value),anchor=px>620?'end':px<50?'start':'middle';
  return '<circle cx="'+px+'" cy="'+py+'" r="5" fill="'+(i?'#ffad00':'#d2dd93')+'"/><text class="extreme" x="'+px+'" y="'+(py-13)+'" text-anchor="'+anchor+'">'+label+' '+temp(value)+'°</text>';
 }).join('');
 const icons=points.filter((p,i)=>i%2===0).map(p=>'<g class="hour-icon" fill="currentColor" transform="translate('+(x(Number(p.hour.slice(0,2)))-9)+',17) scale(.75)">'+dayGlyph(p.code,p.hour).replace(/^<svg[^>]*>/,'').replace('</svg>','')+'</g>').join('');
 return '<svg viewBox="0 0 718 356" role="img" aria-label="当天逐小时'+(field==='feels'?'体感温度':'气温')+'曲线"><defs><linearGradient id="temperatureStroke" x1="0" x2="0" y1="1" y2="0"><stop stop-color="#67b8cc"/><stop offset=".52" stop-color="#f6df62"/><stop offset="1" stop-color="#ff9d00"/></linearGradient><linearGradient id="temperatureArea" x1="0" x2="0" y1="1" y2="0"><stop stop-color="#55a9c0" stop-opacity=".65"/><stop offset=".65" stop-color="#e7d765" stop-opacity=".5"/><stop offset="1" stop-color="#ef9d00" stop-opacity=".55"/></linearGradient></defs><g class="chart-grid">'+grid+'</g>'+icons+paths+extrema+'<g class="chart-labels"><text x="12" y="347">0 时</text><text x="'+x(6)+'" y="347">6 时</text><text x="'+x(12)+'" y="347">12 时</text><text x="'+x(18)+'" y="347">18 时</text></g></svg>';
}
function probabilityChart(points){
 if(!points.some(p=>Number.isFinite(p.probability)))return '<div class="day-empty compact">这一天暂无降水概率数据</div>';
 const x=i=>12+i/23*648,y=p=>172-p*1.4;
 let grid='';for(const v of [0,20,40,60,80,100])grid+='<path d="M12 '+y(v)+'H660"/><text x="670" y="'+(y(v)+5)+'">'+v+'%</text>';
 const bars=points.map((p,i)=>!Number.isFinite(p.probability)?'':'<rect x="'+(x(Number(p.hour.slice(0,2)))-5)+'" y="'+y(p.probability)+'" width="10" height="'+(p.probability*1.4)+'" rx="3"/>').join('');
 return '<svg viewBox="0 0 718 206" role="img" aria-label="逐小时降水概率"><g class="chart-grid">'+grid+'</g><g class="probability-bars">'+bars+'</g><g class="chart-labels"><text x="12" y="199">0 时</text><text x="'+x(6)+'" y="199">6 时</text><text x="'+x(12)+'" y="199">12 时</text><text x="'+x(18)+'" y="199">18 时</text></g></svg>';
}
function renderDayBody(){
 const points=selectedHours(),d=dayPayload.daily||{},i=d.time?.indexOf(selectedDay)??-1,field=dayMode==='feels'?'feels':'temperature';
 const values=points.map(p=>p[field]).filter(v=>Number.isFinite(v));
 const lo=dayMode==='actual'&&d.temperature_2m_min?.[i]!=null?d.temperature_2m_min[i]:values.length?Math.min(...values):null;
 const hi=dayMode==='actual'&&d.temperature_2m_max?.[i]!=null?d.temperature_2m_max[i]:values.length?Math.max(...values):null;
 const probabilities=points.map(p=>p.probability).filter(v=>Number.isFinite(v));
 const max=probabilities.length?Math.max(...probabilities):null;
 const code=d.weather_code?.[i],condition=weather(code);
 $('dayBody').innerHTML='<div class="day-summary"><div><strong>'+temp(hi)+'°<span>'+temp(lo)+'°</span></strong><p>'+(fahrenheit?'华氏度（°F）':'摄氏度（°C）')+'</p></div><span class="summary-icon">'+dayGlyph(code)+'</span><span class="summary-condition">'+escape(condition[1])+'</span></div>'+
 '<div class="day-graph">'+tempChart(points,field)+'</div>'+
 '<div class="day-segment"><button id="dayActual" aria-pressed="'+(dayMode==='actual')+'">实际气温</button><button id="dayFeels" aria-pressed="'+(dayMode==='feels')+'">体感温度</button></div>'+
 '<p class="mode-note">'+(dayMode==='feels'?'综合温度、湿度、风和辐射计算的体感温度。':'所选日期的逐小时气温。')+'</p>'+
 '<section class="day-rain"><h3>降水概率</h3><p>'+(max==null?'暂无数据':'当天最高概率 '+max+'%')+'</p>'+probabilityChart(points)+'</section>'+
 '<section class="day-hourly"><h3>逐小时详情</h3><div class="hour-scroll">'+points.map(p=>'<div><span>'+p.hour+'</span><span>'+dayGlyph(p.code,p.hour)+'</span><b>'+temp(p[field])+'°</b><small>'+(Number.isFinite(p.probability)?p.probability+'%':'—')+'</small></div>').join('')+'</div></section>'+
 '<p class="day-source">Open-Meteo · 城市当地时间 · '+(selectedDay<addDate(today(),-5)?'历史再分析数据':selectedDay<today()?'近期历史模型数据':'天气预报')+'</p>';
 $('dayActual').onclick=()=>{dayMode='actual';renderDayBody()};
 $('dayFeels').onclick=()=>{dayMode='feels';renderDayBody()};
}
const queryDateBeforeDetail=queryDate;
queryDate=function(){const date=$('date').value;if(!date||date<'1940-01-01'||date>addDate(today(),15))return queryDateBeforeDetail();closeSheet();openDay(date)};
$('forecast').onclick=e=>{const row=e.target.closest('[data-day]');if(row){closeSheet();openDay(row.dataset.day)}};
const unitsBeforeDay=$('units').onclick;$('units').onclick=()=>{unitsBeforeDay();if(dayDialog.open&&dayPayload)renderDayBody()};
