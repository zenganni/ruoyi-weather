// The baked view and interactive view share a city selection. Never show an old city's image.
const sceneEl = document.getElementById('scene');
const plate = document.createElement('img');
plate.id = 'cityPlate'; plate.alt = ''; plate.decoding = 'async';
sceneEl.after(plate);
let preset = null, placeKey = '', phase = '', revision = 0, requested = '', orbit = false;
let portraitAttempt = '', portraitToken = 0;
let available = {};
const catalogue = fetch('./plates.json').then(r=>r.ok?r.json():{}).then(j=>available=j).catch(()=>{});
function leavePlate() {
  orbit=true; ++revision; requested=''; document.body.classList.remove('baked-view');
}
document.addEventListener('landmark-focus',leavePlate);
sceneEl.addEventListener('pointermove',e=>{if(e.buttons)leavePlate();},{capture:true});
sceneEl.addEventListener('wheel',leavePlate,{capture:true,passive:true});
for(const id of ['rotateScene','zoomIn','zoomOut'])document.getElementById(id).addEventListener('click',leavePlate,true);
document.getElementById('resetScene').addEventListener('click',()=>{orbit=false;requested='';showPlate();},true);
async function showPlate() {
  await catalogue;
  const key = preset?.scene, time = phase==='dawn'?'dusk':phase;
  if(orbit || !key || !available[key]?.includes(time))return;
  const url='./plates/'+key+'-'+time+'.webp';
  if(requested===url)return;
  requested=url;const mine=++revision;
  try{const next=new Image();next.src=url;await next.decode();
    if(mine!==revision||orbit)return;
    plate.src=url;document.body.style.setProperty('--plate-backdrop','url('+url+')');document.body.classList.add('baked-view');
  }catch{if(mine===revision){requested='';document.body.classList.remove('baked-view');}}
}
document.addEventListener('scene-matched',e=>{
  const key=[city.latitude,city.longitude,e.detail?.scene].join('|');
  if(key!==placeKey){
    ++revision;++portraitToken;portraitAttempt='';requested='';orbit=false;
    document.body.classList.remove('baked-view','photo-view');plate.removeAttribute('src');
    document.getElementById('cityPhoto').style.backgroundImage='';
    document.getElementById('photoCredit').textContent='';placeKey=key;
  }
  preset=e.detail;
  if(preset)showPlate();;
});
document.addEventListener('scene-lighting',e=>{phase=e.detail.phase;showPlate();});
