// Approximate apparent solar position from UTC and geographic coordinates.
export function sunPosition(instant, latitude, longitude) {
  const radians = Math.PI / 180;
  const days = instant.valueOf() / 86400000 - 10957.5;
  const anomaly = (357.529 + .98560028 * days) * radians;
  const ecliptic = (280.459 + .98564736 * days + 1.915 * Math.sin(anomaly) + .020 * Math.sin(2 * anomaly)) * radians;
  const obliquity = 23.439 * radians;
  const declination = Math.asin(Math.sin(obliquity) * Math.sin(ecliptic));
  const ascension = Math.atan2(Math.cos(obliquity) * Math.sin(ecliptic), Math.cos(ecliptic));
  const angle = ((280.46061837 + 360.98564736629 * days + longitude) * radians - ascension);
  const lat = latitude * radians;
  const altitude = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(angle)) / radians;
  const azimuth = (Math.atan2(Math.sin(angle), Math.cos(angle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat)) / radians + 180 + 360) % 360;
  const nearNoon = Math.cos(angle) > Math.cos(Math.PI / 6);
  const phase = altitude < -6 ? 'night' : altitude > 9 || altitude > 0 && nearNoon ? 'day' : Math.sin(angle) < 0 ? 'dawn' : 'dusk';
  return { altitude, azimuth, phase };
}

export function weatherEffects(current = {}) {
  const code = current.weather_code;
  const storm = [95, 96, 99].includes(code);
  const snow = [71, 73, 75, 77, 85, 86].includes(code);
  const rain = !snow && (storm || (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || current.precipitation > 0);
  return { storm, snow, rain, fog: code === 45 || code === 48, speed: Number(current.wind_speed_10m) || 0,
    direction: Number(current.wind_direction_10m) || 0, amount: Number(current.precipitation) || 0 };
}

function startAtmosphere() {
  const canvas = document.querySelector('#weatherFX');
  const ctx = canvas.getContext('2d');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let place = city, effects = weatherEffects(), weatherAt = 0;
  let width = 0, height = 0, frame = 0, previous = 0, nextBolt = 0, flash = 0;
  let streaks = [], gusts = [], bolt = [];
  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight;
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = width * scale; canvas.height = height * scale;
    ctx?.setTransform(scale, 0, 0, scale, 0, 0);
    streaks = Array.from({length: Math.min(400, Math.ceil(width * height / 2600))}, () => ({x:Math.random()*width,y:Math.random()*height,depth:.35+.65*Math.random()}));
    gusts = Array.from({length: 12}, () => ({x:Math.random()*width,y:Math.random()*height,depth:Math.random()}));
  }
  function light() {
    if (!place) return;
    const now = new Date(), light = sunPosition(now, Number(place.latitude), Number(place.longitude));
    document.body.dataset.phase = light.phase;
    document.body.classList.toggle('night', light.phase === 'night');
    document.dispatchEvent(new CustomEvent('scene-lighting',{detail: light}));
    if(data?.current?.weather_code===0)document.getElementById('heroWeatherIcon').textContent=light.phase==='night'?'☾':'☀';
    const clock = document.getElementById('cityClock');
    const tz = place.timezone && place.timezone !== 'auto' ? place.timezone : data?.timezone;
    try {
      clock.textContent = !tz || tz === 'auto' ? '' : new Intl.DateTimeFormat('zh-CN',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);
    } catch { clock.textContent = ''; }
    document.getElementById('skyPhase').textContent = {day:'白昼',night:'夜间',dusk:'黄昏',dawn:'晨光'}[light.phase];
  }
  function restart() {
    cancelAnimationFrame(frame); frame=0; previous=0; flash=0; nextBolt=performance.now()+3500+Math.random()*9000;
    ctx?.clearRect(0,0,width,height);
    document.body.classList.toggle('mist',effects.fog);
    document.body.classList.toggle('overcast',effects.storm || effects.rain || effects.snow);
    if(ctx && !document.hidden && !motion.matches && (effects.rain || effects.snow || effects.speed>=12 || effects.storm)) frame=requestAnimationFrame(draw);
  }
  function draw(t) {
    const dt=Math.min((t-(previous||t))/1000,.05); previous=t;
    ctx.clearRect(0,0,width,height);
    // Meteorological direction is the bearing wind comes FROM.
    const drift=-Math.sin(effects.direction*Math.PI/180)*Math.min(effects.speed,110)*5;
    if(effects.rain || effects.snow){
      const count=Math.floor(streaks.length*Math.min(1,.28+effects.amount*.13+(effects.storm?.34:0)));
      ctx.strokeStyle='rgba(199,220,239,.50)'; ctx.fillStyle='rgba(237,247,255,.8)'; ctx.lineWidth=1;ctx.beginPath();
      for(const p of streaks.slice(0,count)){
        const vx=(drift+(effects.snow?Math.sin(t/850+p.depth*10)*22:0))*p.depth;
        const vy=(effects.snow?65:680)*p.depth;
        p.x=(p.x+vx*dt+width)%width;p.y=(p.y+vy*dt)%height;
        if(effects.snow){ctx.moveTo(p.x+2*p.depth,p.y);ctx.arc(p.x,p.y,2*p.depth,0,Math.PI*2);}
        else{ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+vx*.024,p.y+vy*.024);}
      }
      if(effects.snow)ctx.fill();else ctx.stroke();
    }
    if(effects.speed>=12){
      ctx.strokeStyle='rgba(217,232,228,.20)';ctx.lineWidth=1;
      for(const g of gusts){const sign=drift<0?-1:1;const v=sign*(50+effects.speed*3);g.x+=dt*v*(.65+g.depth);
        if(g.x>width+120||g.x< -120){g.x=sign>0?-100:width+100;g.y=Math.random()*height;}
        const len=sign*(24+g.depth*50);ctx.beginPath();ctx.moveTo(g.x,g.y);ctx.quadraticCurveTo(g.x+len/2,g.y-5,g.x+len,g.y+Math.sin(t/650+g.depth)*3);ctx.stroke();}
    }
    if(effects.storm && t>nextBolt){
      nextBolt=t+12000+Math.random()*17000;flash=1;let x=width*(.15+.7*Math.random());
      bolt=[[x,0]];for(let y=height*.04;y<height*.43;y+=height*.045){x+=(Math.random()-.5)*width*.05;bolt.push([x,y]);}
    }
    if(flash>.01){ctx.fillStyle='rgba(194,209,255,'+flash*.13+')';ctx.fillRect(0,0,width,height);ctx.beginPath();bolt.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle='rgba(224,232,255,'+flash*.8+')';ctx.stroke();flash*=Math.exp(-dt*7);}
    frame=requestAnimationFrame(draw);
  }
  document.addEventListener('city-change',e=>{
    if(!place || place.latitude!==e.detail.latitude || place.longitude!==e.detail.longitude){effects=weatherEffects();weatherAt=0;restart();}
    place={...e.detail};light();
  });
  document.addEventListener('weather-update',e=>{effects=weatherEffects(e.detail);weatherAt=Date.now();light();restart();});
  document.addEventListener('scene-ready',light);
  new ResizeObserver(resize).observe(canvas);resize();light();motion.addEventListener('change',restart);
  function tick(){if(document.hidden)return;light();if(weatherAt && Date.now()-weatherAt>=15*60000 && !document.body.classList.contains('loading')){weatherAt=Date.now();load();}}
  setInterval(tick,30000);document.addEventListener('visibilitychange',()=>{restart();tick();});
}
if(typeof document!=='undefined')startAtmosphere();
