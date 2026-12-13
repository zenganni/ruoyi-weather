const canvas=document.getElementById('skyCanvas'),ctx=canvas.getContext('2d');
const orb=document.getElementById('skyOrb'),orbContext=orb.getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let width=1,height=1,phase='night',code=null,wind=0,last=0,frame=0;
let stars=[],cloudTexture=null;
let seed=52719;
const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
function cloudNoise(){
 const c=document.createElement('canvas');c.width=512;c.height=192;
 const cctx=c.getContext('2d'),data=cctx.createImageData(c.width,c.height);
 const grids=Array.from({length:5},(_,o)=>{const w=8*2**o,h=4*2**o;return {w,h,values:Float32Array.from({length:w*h},random)}});
 const smooth=t=>t*t*(3-2*t);
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
  let value=0,weight=0;
  grids.forEach((g,i)=>{const u=x/c.width*(g.w-1),v=y/c.height*(g.h-1),ix=Math.floor(u),iy=Math.floor(v),fx=smooth(u-ix),fy=smooth(v-iy),at=(a,b)=>g.values[Math.min(g.h-1,b)*g.w+Math.min(g.w-1,a)];const n=(at(ix,iy)*(1-fx)+at(ix+1,iy)*fx)*(1-fy)+(at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx)*fy;value+=n/2**i;weight+=1/2**i;});
  const density=Math.max(0,(value/weight-.46)*3.5);
  const fade=Math.sin(Math.PI*y/c.height)**.65;
  const i=(y*c.width+x)*4;data.data[i]=230;data.data[i+1]=237;data.data[i+2]=242;data.data[i+3]=Math.min(230,density*fade*220);
 }
 cctx.putImageData(data,0,0);return c;
}
const cloudy=()=>code===3||code===45||code===48||code>=51;
function resize(){
 width=innerWidth;height=innerHeight;const scale=Math.min(devicePixelRatio||1,1.5);
 canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);ctx?.setTransform(scale,0,0,scale,0,0);
 stars=Array.from({length:Math.min(210,Math.floor(width/7))},()=>({x:random(),y:random()*.76,r:.35+random()*1.15,alpha:.18+random()*.65,p:random()*6.28}));
 draw(performance.now());
}
function glow(context,x,y,r,color){const g=context.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'transparent');context.fillStyle=g;context.fillRect(x-r,y-r,r*2,r*2);}
function drawOrb(){
 const size=220;orb.width=size*2;orb.height=size*2;const c=orbContext;if(!c)return;c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,size,size);
 const night=phase==='night',twilight=phase==='dawn'||phase==='dusk';
 orb.style.opacity=cloudy()?'.12':code===2?'.55':'1';
 if(night){
  glow(c,110,110,109,'rgba(190,213,235,.18)');glow(c,110,110,69,'rgba(220,231,245,.25)');
  const r=39,g=c.createRadialGradient(98,94,1,111,111,r);g.addColorStop(0,'#f7f5e6');g.addColorStop(.74,'#d3d6d4');g.addColorStop(1,'#778999');c.fillStyle=g;c.beginPath();c.arc(110,110,r,0,Math.PI*2);c.fill();
  c.save();c.beginPath();c.arc(110,110,r-1,0,Math.PI*2);c.clip();
  let n=42;const rand=()=>((n=(1664525*n+1013904223)>>>0)/4294967296);
  for(let i=0;i<65;i++){const x=76+rand()*65,y=74+rand()*70,cr=.6+rand()*4.6;c.fillStyle='rgba(70,90,110,'+(.025+rand()*.12)+')';c.beginPath();c.ellipse(x,y,cr,cr*.7,rand(),0,Math.PI*2);c.fill();}
  const shade=c.createLinearGradient(85,80,140,117);shade.addColorStop(0,'rgba(11,27,44,0)');shade.addColorStop(.63,'rgba(11,27,44,.08)');shade.addColorStop(1,'rgba(11,27,44,.55)');c.fillStyle=shade;c.fillRect(65,65,90,90);c.restore();
 }else{
  glow(c,110,110,110,twilight?'rgba(255,166,82,.40)':'rgba(255,246,198,.42)');glow(c,110,110,65,twilight?'rgba(255,188,110,.47)':'rgba(255,249,219,.56)');
  const g=c.createRadialGradient(110,110,0,110,110,25);g.addColorStop(0,'#fffef4');g.addColorStop(.72,twilight?'#ffd59c':'#fffad7');g.addColorStop(1,'rgba(255,238,180,0)');c.fillStyle=g;c.beginPath();c.arc(110,110,25,0,Math.PI*2);c.fill();
 }
}
function draw(t){
 if(!ctx)return;
 const night=phase==='night',twilight=phase==='dawn'||phase==='dusk',overcast=cloudy();
 const gradient=ctx.createLinearGradient(0,0,0,height);
 const colors=night?['#091427','#172d49','#4e6170']:twilight?['#526b8a','#bca2a1','#edc9a4']:['#4f94c6','#a7cee2','#e0e8e5'];
 if(overcast&&!night){colors[0]='#647e91';colors[1]='#a6b6c2';colors[2]='#d7dfe2'}
 gradient.addColorStop(0,colors[0]);gradient.addColorStop(.56,colors[1]);gradient.addColorStop(1,colors[2]);ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
 if(night){
  glow(ctx,width*.67,height*.78,width*.65,'rgba(213,176,120,.065)');
  if(!overcast){for(const star of stars){const flicker=reduced.matches?1:.86+.14*Math.sin(t/2600+star.p);ctx.fillStyle='rgba(218,231,247,'+star.alpha*flicker*(code===2?.45:1)+')';ctx.beginPath();ctx.arc(star.x*width,star.y*height,star.r,0,Math.PI*2);ctx.fill();}}
 }
 if(cloudTexture){
  const moving=reduced.matches?0:(t/1000*(2+Math.min(wind,90)*.12))%(width*1.5);
  ctx.globalAlpha=night?(overcast?.28:.09):overcast?.72:.39;
  const w=width*1.6,h=height*.53;
  for(let i=-1;i<2;i++)ctx.drawImage(cloudTexture,-moving+i*w,-height*.05,w,h);
  ctx.globalAlpha=1;
 }
}
function animate(t){if(document.hidden){frame=0;return;}if(t-last>80){last=t;draw(t)}frame=requestAnimationFrame(animate)}
function restart(){cancelAnimationFrame(frame);draw(performance.now());drawOrb();if(!reduced.matches&&!document.hidden)frame=requestAnimationFrame(animate)}
cloudTexture=cloudNoise();new ResizeObserver(resize).observe(document.documentElement);
document.addEventListener('scene-lighting',e=>{if(phase!==e.detail.phase){phase=e.detail.phase;restart()}});
document.addEventListener('weather-update',e=>{code=e.detail.weather_code;wind=Number(e.detail.wind_speed_10m)||0;restart()});
let placeKey='';
document.addEventListener('city-change',e=>{const key=e.detail.latitude+','+e.detail.longitude;if(key!==placeKey){code=null;wind=0;placeKey=key;restart()}});
document.addEventListener('visibilitychange',restart);reduced.addEventListener('change',restart);
phase=document.body.dataset.phase||'night';resize();restart();
