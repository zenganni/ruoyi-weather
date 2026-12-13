import * as T from './vendor/three.module.js';

const host = document.getElementById('scene');
const scene = new T.Scene();
const camera = new T.OrthographicCamera(-18,18,13,-13,.1,180);
const world = new T.Group();
scene.add(world);
let renderer, software=false, fallbackCanvas, fallbackContext;
try {
  renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.setClearColor(0x0a1726,0);
  host.appendChild(renderer.domElement);
} catch {
  software=true;fallbackCanvas=document.createElement('canvas');
  fallbackContext=fallbackCanvas.getContext('2d',{alpha:true});
  host.appendChild(fallbackCanvas);document.body.classList.add('software-scene');
}
const surface=software?fallbackCanvas:renderer.domElement;
const hemi=new T.HemisphereLight(0xfff4db,0x727b83,1.25);
const sun=new T.DirectionalLight(0xffe2b0,2.1);
sun.position.set(-20,30,14);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-26,right:26,top:24,bottom:-24,near:1,far:100});
sun.shadow.normalBias=.045;sun.shadow.bias=-.00015;
scene.add(sun,hemi);
const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,metalness:.015,side:T.DoubleSide});
const lamps=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
let pieces=[],part,seed=1,phase='day',heading=.559,tilt=.559,zoom=1,dirty=true,rotating=false;
let litGain=0,solarDirection=[-.53,.76,.37],tint=[1,.98,.92],ambient=.57;
const turn=Math.PI*2, rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
const pick=a=>a[Math.floor(rand()*a.length)];
const rgbCache=new Map();
function rgb(hex){if(!rgbCache.has(hex))rgbCache.set(hex,[hex>>16&255,hex>>8&255,hex&255]);return rgbCache.get(hex)}
function section(title,build){const prev=part;part={title,verts:[],cols:[],glowVerts:[],glowCols:[]};pieces.push(part);build();part=prev;}
function tri(a,b,c,col,glow=false){
  const v=glow?part.glowVerts:part.verts,k=glow?part.glowCols:part.cols;
  v.push(...a,...b,...c);k.push(col);
}
function quad(a,b,c,d,col,glow=false){tri(a,b,c,col,glow);tri(a,c,d,col,glow)}
function block(x,y,z,w,h,d,col,glow=false){
  const a=x-w/2,b=x+w/2,f=z+d/2,g=z-d/2,t=y+h;
  quad([a,t,f],[b,t,f],[b,t,g],[a,t,g],col,glow);
  quad([a,y,f],[b,y,f],[b,t,f],[a,t,f],col,glow);
  quad([b,y,g],[a,y,g],[a,t,g],[b,t,g],col,glow);
  quad([b,y,f],[b,y,g],[b,t,g],[b,t,f],col,glow);
  quad([a,y,g],[a,y,f],[a,t,f],[a,t,g],col,glow);
}
function column(x,y,z,rb,rt,h,col,n=10,offset=0,glow=false){
 const ring=(r,i,yy)=>[x+Math.cos(offset+i*turn/n)*r,yy,z+Math.sin(offset+i*turn/n)*r];
 for(let i=0;i<n;i++){
  const a=ring(rb,i,y),b=ring(rb,i+1,y),c=ring(rt,i+1,y+h),d=ring(rt,i,y+h);
  quad(b,a,d,c,col,glow);if(rt>0)tri([x,y+h,z],c,d,col,glow);
 }
}
function rod(a,b,r,col,n=5){
 const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);if(axis.lengthSq()<1e-8)return;axis.normalize();
 const u=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.8?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize();
 const v=new T.Vector3().crossVectors(axis,u);
 const p=(q,i)=>q.map((num,k)=>num+r*(u.getComponent(k)*Math.cos(i*turn/n)+v.getComponent(k)*Math.sin(i*turn/n)));
 for(let i=0;i<n;i++)quad(p(a,i+1),p(a,i),p(b,i),p(b,i+1),col);
}
function ellipsoid(x,y,z,rx,ry,rz,col,n=9,m=5){
 const p=(i,j)=>{const a=i*turn/n,b=j*Math.PI/m-Math.PI/2;return [x+rx*Math.cos(a)*Math.cos(b),y+ry*Math.sin(b),z+rz*Math.sin(a)*Math.cos(b)]};
 for(let j=0;j<m;j++)for(let i=0;i<n;i++)quad(p(i+1,j),p(i,j),p(i,j+1),p(i+1,j+1),col);
}
function lowerRoof(x,y,z,w,d,rise,col,traditional=true){
 // A hipped roof has four curved slopes; the eaves rise gently at each corner.
 const ridge=Math.max(w*.16,(w-d)*.47),flare=traditional?Math.min(.30,rise*.36):0;
 const corners=[[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2],[-w/2,-d/2]];
 const peak=[[-ridge,0],[ridge,0],[ridge,0],[-ridge,0],[-ridge,0]];
 for(let side=0;side<4;side++){
   const [a,b]=[corners[side],corners[side+1]], [c,e]=[peak[side],peak[side+1]];
   const p=(u,t)=>{const ax=a[0]+u*(b[0]-a[0]),az=a[1]+u*(b[1]-a[1]),cx=c[0]+u*(e[0]-c[0]);
    return [x+ax*(1-t)+cx*t, y+rise*(traditional?t*t:t)+flare*Math.pow(Math.abs(u*2-1),3)*(1-t)*(1-t),z+az*(1-t)];};
   for(let j=0;j<8;j++)for(let k=0;k<3;k++)quad(p(j/8,k/3),p(j/8,(k+1)/3),p((j+1)/8,(k+1)/3),p((j+1)/8,k/3),col);
   for(let j=0;j<8;j++)rod(p(j/8,0),p((j+1)/8,0),.032,traditional?0x85827a:0x795a4c,4);
   if(w>2.9&&traditional){for(let j=0;j<=12;j++){for(let k=0;k<2;k++)rod(p(j/12,k/2),p(j/12,(k+1)/2),.014,0x6e7471,3)}}
   if(traditional&&w>2.7){for(let k=0;k<3;k++)rod(p(0,k/3),p(0,(k+1)/3),.052,0x998773,4);}
 }
 rod([x-ridge-.06,y+rise+.02,z],[x+ridge+.06,y+rise+.02,z],.045,traditional?0x968a77:col,5);
}
function cornice(x,y,z,w,d,col){block(x,y,z,w,.09,d,col)}
function windows(x,y,z,w,h,d,cols=4,rows=2,old=false){
 const pane=old?0x674f42:0x4c6470,frame=old?0xb99774:0xa9b0a6;
 for(const axis of [0,1])for(const side of [-1,1]){
  const width=axis?d:w,count=axis?Math.max(2,Math.round(cols*d/w)):cols;
  for(let i=0;i<count;i++)for(let j=0;j<rows;j++){
    const u=(i+.5)*width/count-width/2,py=y+.18+h*(j+.12)/rows,pw=width/count*(old?.48:.58),ph=h/rows*.57;
    const xx=x+(axis?side*(w/2+.012):u),zz=z+(axis?u:side*(d/2+.012));
    // Single facade quad per pane avoids stacks of coincident faces.
    const glass=rand()<.22?0xe4ad67:pane;
    if(axis)quad([xx,py,zz-pw/2],[xx,py,zz+pw/2],[xx,py+ph,zz+pw/2],[xx,py+ph,zz-pw/2],glass,glass!==pane);
    else quad([xx-pw/2,py,zz],[xx+pw/2,py,zz],[xx+pw/2,py+ph,zz],[xx-pw/2,py+ph,zz],glass,glass!==pane);
    if(old&&w>3){block(xx,py-.05,zz,axis?.04:pw+.07,.05,axis?pw+.07:.04,frame)}
  }
 }
}
const jade=0x3e514d,red=0x973f32,stone=0x9c9384,ivory=0xdcd0b5,blue=0x415e70,brass=0xb79860;
function hall(x,y,z,w,d,h,roofCol=jade,wall=red){
 block(x,y,z,w+.13,.18,d+.13,0xad9d88);
 block(x,y+.18,z,w*.84,h-.18,d*.72,wall);windows(x,y+.18,z,w*.84,h-.2,d*.72,Math.max(3,Math.round(w/.65)),1,true);
 for(const k of [-1,1])for(let i=0;i<5;i++)column(x+(i-2)*w*.227,y+.17,z+k*d*.43,.052,.048,h-.12,0xac4531,6);
 cornice(x,y+h,z,w,d,0x87694a);cornice(x,y+h+.08,z,w+.14,d+.14,0x796c4f);
 lowerRoof(x,y+h+.17,z,w+.64,d+.64,Math.min(1.12,d*.35),roofCol);
}
function archBlock(x,y,z,w,h,d,col,ratio=.46){
 const radius=w*ratio/2,spring=h*.38;
 block(x-(w/2+radius)/2,y,z,w/2-radius,h,d,col);block(x+(w/2+radius)/2,y,z,w/2-radius,h,d,col);
 for(let i=0;i<14;i++){
  const a=i*Math.PI/14,b=(i+1)*Math.PI/14;
  const px=x+radius*Math.cos(a),qx=x+radius*Math.cos(b),py=y+spring+radius*Math.sin(a),qy=y+spring+radius*Math.sin(b);
  for(const sign of [-1,1]){const zz=z+sign*d/2;quad([px,py,zz],[qx,qy,zz],[qx,y+h,zz],[px,y+h,zz],col);
   rod([px,py+.035,zz],[qx,qy+.035,zz],.033,0xcbbaa1,4);}
  quad([px,py,z-d/2],[qx,qy,z-d/2],[qx,qy,z+d/2],[px,py,z+d/2],0x766f63);
 }
 cornice(x,y+h,z,w+.08,d+.08,col);
}
function tree(x,z,s=1,type='broad'){
 const greens=[0x495942,0x596849,0x63704c,0x69774c,0x475b45];
 column(x,.12,z,.07*s,.045*s,1.0*s,0x6c5846,5);
 if(type==='cypress'){column(x,.46*s,z,.40*s,.04*s,1.7*s,pick(greens),8);return}
 for(let i=0;i<4;i++){const a=i*2.4;ellipsoid(x+Math.cos(a)*.23*s,(.95+rand()*.34)*s,z+Math.sin(a)*.23*s,(.32+rand()*.16)*s,.46*s,.36*s,pick(greens),6,3);}
}
function lamp(x,z){column(x,.14,z,.034,.024,1.0,0x504536,5);block(x,1.14,z,.13,.18,.13,0xffce81,true);column(x,1.32,z,.12,0,.08,0x554c3f,4,Math.PI/4)}
function walker(x,z){const c=pick([0x85534a,0x495866,0x363d42,0xac8769,0xa69c81]);column(x,.13,z,.052,.055,.22,c,5);ellipsoid(x,.4,z,.050,.063,.05,0xbda995,5,3);}
function plinth(){
 block(0,-1.04,0,30,.34,23,0x333d3e);block(0,-.70,0,29.98,.45,22.98,0x55564e);
 block(0,-.25,0,30,.14,23,0x757161);block(0,-.11,0,29.97,.18,22.97,0x928d77);
 block(0,.07,0,29.62,.025,22.63,0xb2a68c);
}
function paving(x,z,w,d){block(x,.10,z,w,.035,d,0xb9ae98);
 for(let i=-w/2+.7;i<w/2;i+=.85)block(x+i,.137,z,.018,.004,d,0xa69a84);
 for(let j=-d/2+.7;j<d/2;j+=.85)block(x,.138,z+j,w,.004,.018,0xa69a84);
}
function water(x,z,w,d){block(x,.105,z,w,.085,d,0x457a7d);
 for(let i=0;i<70;i++){const len=.09+rand()*.8;block(x+(rand()-.5)*(w-len),.193,z+(rand()-.5)*(d-.08),len,.004,.02,pick([0x54888b,0x709b99,0x548283]));}
}
function deck(x,z,w,d){block(x,.11,z,w,.22,d,0x9c9385);block(x,.33,z,w,.045,d,0xc7b9a0)}
function boat(x,z,s=1){
 const hull=0x684f42;block(x,.2,z,1.7*s,.15*s,.48*s,hull);
 for(const sign of [-1,1]){tri([x+sign*1.1*s,.36,z],[x+sign*.84*s,.36,z-.24*s],[x+sign*.84*s,.36,z+.24*s],hull)}
 block(x,.35,z,.94*s,.28*s,.41*s,0xe0d2b6);block(x,.62,z,1.05*s,.058*s,.48*s,0x576667);
}
function oldHouse(x,z,w,d,h,style){
 const chinese=['xian','beijing','fuzhou','chengdu','hangzhou','tokyo'].includes(style);
 const wall=style==='fuzhou'?pick([0xdad7c4,0xc7c8b8,0xd5cfbb]):chinese?pick([0x9f8a72,0xb5a088,0xa18e78,0xb4a790]):pick([0xc0ad95,0xd5c4aa,0xae9887,0xb39482,0xc4aa90]);
 block(x,.13,z,w,h,d,wall);windows(x,.14,z,w,h,d,Math.max(2,Math.round(w/.55)),Math.max(1,Math.round(h/.68)),true);
 cornice(x,h+.13,z,w+.08,d+.08,0x837665);
 lowerRoof(x,h+.20,z,w+.23,d+.24,.36+rand()*.13,chinese?pick([0x4a5150,0x60605b,0x5c625c]):pick([0x765c52,0x705e59,0x606b70,0x8c6453]),chinese);
 if(style==='fuzhou')for(const sign of [-1,1]){
  const xx=x+sign*w/2;for(let j=0;j<5;j++){const b=(1-Math.sin(j*Math.PI/4))*.27;block(xx,h+.15,z+(j-2)*d*.215,.075,.3+b,d*.22,0xd8d7c8);block(xx,h+.45+b,z+(j-2)*d*.215,.11,.05,d*.23,0x555a54);}
 }
 if(!chinese){block(x+w*.26,h+.3,z-.24,.15,.49,.19,0x77665a)}
}
function avenue(x,z,w,d){block(x,.105,z,w,.028,d,0x716f64);if(w>d){for(let i=-w/2+.55;i<w/2-.3;i+=1.3)block(x+i,.136,z,.5,.009,.043,0xc3b696)}else{for(let j=-d/2+.5;j<d/2-.3;j+=1.3)block(x,.136,z+j,.043,.009,.5,0xc3b696)}}
function neighborhood(style,areas){
 for(const [x,z,w,d,rows,cols] of areas){
   for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    const px=x+(col+.5-cols/2)*w/cols,pz=z+(row+.5-rows/2)*d/rows;
    const ww=w/cols*(.70+rand()*.1),dd=d/rows*(.59+rand()*.12);
    oldHouse(px,pz,ww,dd,1.03+rand()*(style==='paris'?1.67:.82),style);
    if((row+col)%2===0)tree(px-ww*.43,pz+dd*.68,.55+rand()*.25);
    if((row+col)%3===0){lamp(px+ww*.38,pz+dd*.65);walker(px+ww*.2,pz+dd*.7)}
  }
 }
}
function perimeterTrees(points){for(const [x,z,s] of points)tree(x,z,s||1)}
function stairs(x,y,z,w,n,rise,run){for(let i=0;i<n;i++)block(x,y,z-i*run,w,(i+1)*rise,run+.01,0xbeb29b)}
function annex(x,z){hall(x,.16,z,2.35,1.55,1.18);}
function pagoda(x,z,levels,style){
 let y=.26;
 if(style==='brick'){
  for(let j=0;j<levels;j++){
    const w=3.64-j*.357,h=1.13-j*.041,c=pick([0xb69570,0xb79c79,0xad9273]);
    block(x,y,z,w,h,w,c);
    for(const sign of [-1,1]){block(x,y+.09,z+sign*(w/2+.012),.24,h*.60,.025,0x655849);block(x+sign*(w/2+.012),y+.09,z,.025,h*.60,.24,0x655849);}
    for(let k=0;k<3;k++)cornice(x,y+h-.08+k*.078,z,w+.08+k*.08,w+.08+k*.08,c);
    y+=h+.14;
  }
  column(x,y,z,.26,.13,.42,stone,8);column(x,y+.42,z,.09,.01,.36,brass,8);return;
 }
 const black=style==='black',white=style==='white',oct=8;
 const body=black?0x696a60:white?0xd8d2ba:0xa45c44,tiles=black?0x565a53:white?0xbebba7:0x556259;
 for(let j=0;j<levels;j++){
  const r=(white?1.50:1.71)*(1-j*.085),h=(white?.88:.89)*(1-j*.028);
  column(x,y,z,r*.84,r*.8,h,body,oct,Math.PI/8);
  for(let s=0;s<oct;s++){const a=s*turn/oct,xx=x+Math.cos(a)*r*.77,zz=z+Math.sin(a)*r*.77;column(xx,y+.16,zz,.062,.062,h*.68,black?0x3b403b:0x867561,5)}
  column(x,y+h-.10,z,r*.99,r*1.1,.12,tiles,oct,Math.PI/8);
  column(x,y+h+.02,z,r*1.10,r*.57,.32,tiles,oct,Math.PI/8);y+=h+.34;
 }
 column(x,y,z,.28,.04,.44,brass,8);for(let j=0;j<4;j++)column(x,y+.37+j*.115,z,.12-j*.016,.08,.08,brass,8);
}
function bell(x,z){
 archBlock(x,.15,z,4.9,1.42,4.1,0x898476,.36);paving(x,z+3.1,5,1.6);stairs(x,.14,z+2.98,1.35,6,.115,.15);
 hall(x,1.69,z,4.45,3.52,1.22,jade);hall(x,3.06,z,3.49,2.65,1.06,jade);lowerRoof(x,4.5,z,3.42,2.69,1.1,jade);
 for(const side of [-1,1])for(let i=-3;i<=3;i++)block(x+i*.64,1.66,z+side*1.98,.08,.31,.08,ivory);
 column(x,5.55,z,.13,.035,.55,brass,8);
}
function rampart(x,z,w,d){
 const front=d<w,len=front?w:d,inc=.6;
 block(x,.15,z,w,1.65,d,0x88867b);block(x,1.8,z,w+.1,.12,d+.1,0xa39986);
 for(let i=-len/2+.2;i<len/2-.1;i+=inc){const xx=x+(front?i:0),zz=z+(front?0:i);
 block(xx,1.92,zz,front?.34:w+.07,.26,front?d+.07:.34,0x999486);}
}
function xian(){
 section('西安城墙',()=>{for(const x of [-13,13])rampart(x,0,.75,18.5);rampart(0,-9,26,.7);
 for(const x of [-8.13,8.13])rampart(x,8.9,9.75,.7);
 archBlock(0,.13,8.9,6.6,1.86,1.25,0x878376,.33);hall(0,2.04,8.9,4.12,1.47,1.05);
 for(const x of [-12.9,12.9])for(const z of [-9,9]){block(x,.13,z,1.8,1.95,1.8,0x898478);hall(x,2.12,z,1.65,1.35,.72);}
 });
 section('西安钟楼',()=>bell(-5.1,4.0));section('大雁塔',()=>{deck(6,-4,5,5);pagoda(6,-4,7,'brick');});
 neighborhood('xian',[[-6,-4.0,11.7,6.6,3,4],[5.9,4.3,9.1,5.4,2,4]]);
 avenue(.4,0,1.7,16);for(let i=-7;i<=7;i+=1.6){lamp(-.79,i);walker(1.48,i+.22)}
}
function fuzhou(){
 avenue(0,0,2.4,21.8);paving(-7,4.6,8.1,7.7);paving(7,-4.9,8.2,7.8);
 section('于山白塔',()=>{deck(7,-5,4.7,4.7);pagoda(7,-5,7,'white');});
 section('乌山乌塔',()=>{deck(-7,4.5,4.9,4.8);pagoda(-7,4.5,7,'black');});
 section('三坊七巷',()=>{neighborhood('fuzhou',[[-7,-4.65,12.3,10.8,4,4],[7.3,4.35,12.3,10.4,4,4]]);
  for(const x of [-1.06,1.06]){for(let z=-9.6;z<10;z+=1.15){if(Math.round((z+9.6)/1.15)%3===0)lamp(x,z);walker(x*.81,z+.15)}}
  for(let i=0;i<4;i++){oldHouse(-11.7+i*2.6,9.1,2.25,1.65,1.45,'fuzhou');oldHouse(2.8+i*2.55,-9.35,2.12,1.45,1.40,'fuzhou')}
 });
 perimeterTrees([[-11,4.4,1.3],[-10,3.3,1.15],[-4.2,4.6,1.3],[-7,7.6,1.2],[9.8,-5,1.3],[6,-2.15,1.3],[4.1,-3.16,1]]);
}
function beijing(){
 section('故宫太和殿',()=>{paving(-5,-1,11.7,16.7);for(const x of [-10.8,.8])block(x,.15,-1,.28,.96,16.8,red);
 for(const z of [-9.3,7.3])block(-5,.15,z,11.88,.97,.26,red);
 for(const z of [-6.3,-.9,4.7]){for(let j=0;j<3;j++)block(-5,.15+j*.17,z,7.65-j*.37,.17,3.9-j*.22,ivory);
 hall(-5,.66,z,6.78,2.85,1.3,0xb28b42);stairs(-5,.15,z+2.5,1.47,4,.13,.18);}
 for(const x of [-9.69,-.38])for(const z of [-6.4,-2.5,1.15,4.85])hall(x,.14,z,1.3,2.55,.85,0xa58046);
 });
 section('天坛祈年殿',()=>{const x=7,z=1;for(let i=0;i<3;i++)column(x,.15+i*.26,z,4.0-i*.49,4.0-i*.49,.26,ivory,40);
 let y=.93;for(let j=0;j<3;j++){const r=2.42-j*.51;column(x,y,z,r*.78,r*.78,.74,red,32);
 for(let i=0;i<16;i++)column(x+Math.cos(i*turn/16)*r*.78,y+.02,z+Math.sin(i*turn/16)*r*.78,.045,.045,.72,0xb8905e,5);
 column(x,y+.74,z,r*.84,r*1.03,.13,0x456b7c,32);column(x,y+.87,z,r*1.04,r*.64,.39,0x314e69,32);y+=1.1;}
 column(x,y,z,1.37,.07,.7,0x364f6c,32);ellipsoid(x,y+.81,z,.13,.20,.13,brass);
 });
 neighborhood('beijing',[[7,-7.4,12,4.8,2,5],[7.1,8.2,12,3.85,2,5],[-5,9.5,14,2.2,1,5]]);
}
function towerBlock(x,z,w,d,h,col,tiered=false){
 const floors=Math.max(3,Math.round(h/.45)),pitch=h/floors;
 block(x,.16,z,w,h,d,col);
 for(let i=0;i<floors;i++){const y=.17+i*pitch;
  for(const s of [-1,1]){
   block(x,y+.12,z+s*(d/2+.012),w*.91,pitch*.5,.027,0x63818a);
   block(x+s*(w/2+.012),y+.12,z,.027,pitch*.5,d*.91,0x68838b);
   if(tiered){for(let j=0;j<4;j++)block(x+(j-1.5)*w/4,y+.02,z+s*d/2,w*.035,pitch,.045,col)}
  }
 }cornice(x,h+.16,z,w+.06,d+.06,col);
}
function sailTower(x,z,h,w){
 const rings=24, sides=18;
 const p=(i,j)=>{const t=i/rings,a=j*turn/sides,shape=Math.max(.035,Math.sqrt(1-t*t)*(1-.46*t));return[x+w*(Math.cos(a)*shape+.64*t*t),.16+h*t,z+Math.sin(a)*shape*w*.78]};
 for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
  quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),j%5===0?0x62848a:0x70969e);
  if(i%2===0)rod(p(i,j),p(i,j+1),.020,0xb1c4be,3);
 }
 for(let j=0;j<sides;j+=3)for(let i=0;i<rings;i+=3)rod(p(i,j),p(i+3,j),.031,0xbecdc8,4);
}
function xiamen(){
 water(0,3.2,29.55,15.95);deck(-4.9,2.4,12.1,8.55);
 section('鼓浪屿八卦楼',()=>{const x=-5,z=2;
  block(x,.38,z,3.65,1.72,2.95,0xb7795c);windows(x,.37,z,3.65,1.72,2.95,7,2,true);cornice(x,2.12,z,3.85,3.16,ivory);
  column(x,2.23,z,1.20,1.20,.52,0xd4bd97,8,Math.PI/8);column(x,2.75,z,1.22,.83,.45,0xa45745,8,Math.PI/8);
  column(x,3.20,z,.83,.13,.64,0x9d5141,8,Math.PI/8);column(x,3.84,z,.09,.03,.35,brass,8);
  for(let i=0;i<5;i++)column(x+(i-2)*.67,.39,z+1.57,.065,.055,1.46,ivory,6);
 });
 for(const [x,z] of [[-8.7,.35],[-8.55,3.7],[-2.15,4.2],[-1.9,1],[-4.9,5.6]])oldHouse(x,z,1.8,1.24,1.31,'xiamen');
 section('世茂海峡大厦',()=>{deck(6.15,-4.85,6.8,4.65);sailTower(4.65,-4.85,9.25,1.25);sailTower(7.7,-4.85,8.64,1.19);});
 neighborhood('xiamen',[[-7.3,-7.7,13.1,6.0,2,5],[.8,-8.45,3.5,3.75,2,2],[8.6,-9,9,3.2,1,5]]);
 for(let i=0;i<6;i++)boat(-12+i*4.3,7.8+rand()*2,.62+rand()*.3);
 perimeterTrees([[-10,2,1.2],[-5.7,-.9,1.1],[-1,5.1,1],[-8.2,5.65,1.35],[.4,1.65,.9]]);
}
function shanghai(){
 water(-3.2,0,5.3,22.45);avenue(.04,0,.80,22);
 section('东方明珠',()=>{const x=2.9,z=3.1;deck(x,z,4.9,4);for(let i=0;i<3;i++){
  const a=i*turn/3;rod([x+Math.cos(a)*1.60,.34,z+Math.sin(a)*1.60],[x,3.25,z],.22,0xacb1a9,9);
  column(x+Math.cos(a)*.31,1.0,z+Math.sin(a)*.31,.105,.10,6.3,0xb2bbb6,8);}
  for(const [y,r] of [[2.68,1.16],[7.18,.78],[8.65,.27]]){
   ellipsoid(x,y,z,r,r,r,0xad6579,18,9);
   column(x,y-.08,z,r*1.008,r*1.008,.135,0xc6b8b1,24);}
  column(x,7.6,z,.14,.045,2.13,0xa4afa9,12);column(x,9.73,z,.046,.012,.88,0xbcb9a6,7);
 });
 section('陆家嘴天际线',()=>{const x=6.8,z=-4;
  const rings=23,N=15,p=(i,j)=>{const t=i/rings,a=j*turn/N+t*1.75,r=(1-.50*t)*(1.14+.22*Math.cos(j*turn/N*3));return[x+r*Math.cos(a),.15+9.5*t,z+r*Math.sin(a)]};
  for(let i=0;i<rings;i++)for(let j=0;j<N;j++){quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),j%4===0?0x6c929e:0x8aa7ac);if(i%2===0)rod(p(i,j),p(i,j+1),.018,0xbfccc6,3);}
  const tx=10,tz=-3;for(let j=0;j<7;j++){const w=2.35-j*.24;block(tx,.15+j*.96,tz,w,.95,w,0x8e9895);for(let i=0;i<3;i++)cornice(tx,.32+j*.96+i*.27,tz,w+.05,w+.05,0xbbc4bb)}
  column(tx,6.87,tz,.19,.03,.96,0xa2aaa0,6);
 });
 neighborhood('shanghai',[[-9.7,0,7.5,20.7,6,3],[7.1,8.5,12.2,4.45,2,5]]);
 for(let i=0;i<4;i++)boat(-4.5+i*.8,-8+i*4.8,.64);
}
function archedBridge(x,z,span,width,axis='x'){
 const point=(u,y,v)=>axis==='x'?[x+u,y,z+v]:[x+v,y,z+u];
 const curve=u=>.31+1.1*(1-(u*2/span)**2);
 for(let i=0;i<22;i++){const a=-span/2+i*span/22,b=a+span/22,ya=curve(a),yb=curve(b);
  quad(point(a,ya,-width/2),point(a,ya,width/2),point(b,yb,width/2),point(b,yb,-width/2),0xb6ada0);
  for(const s of [-1,1]){quad(point(a,ya,s*width/2),point(b,yb,s*width/2),point(b,yb-.23,s*width/2),point(a,ya-.23,s*width/2),stone);
   rod(point(a,ya+.32,s*width/2),point(b,yb+.32,s*width/2),.040,0xc8bfae);
   if(i%3===0)rod(point(a,ya,s*width/2),point(a,ya+.39,s*width/2),.047,0xc8bfae);}
 }
}
function hangzhou(){
 water(-1,.1,25,19.4);
 for(let i=0;i<8;i++){const x=-11.8+i*3.25;ellipsoid(x,.1,-9.0,2.45,1.48+rand(),1.6,pick([0x65745b,0x5e705b,0x76826a]),10,5)}
 section('雷峰塔',()=>{deck(8.7,3.15,7.0,7.7);pagoda(8.7,3,5,'wood');for(let i=0;i<12;i++){const a=turn*i/12;tree(8.7+Math.cos(a)*2.88,3+Math.sin(a)*3.02,.88)}});
 section('西湖断桥',()=>{deck(-4.8,-1.6,1.5,3.9);archedBridge(-4.8,3.2,7.62,1.5,'z');deck(-4.8,8.65,1.5,3.9)});
 for(let i=0;i<12;i++)tree(-13.2+rand()*.65,-8.25+i*1.48,1.13);
 for(let i=0;i<5;i++)boat(-9.2+i*3.55,-2.9+i%2*3.6,.58);
 neighborhood('hangzhou',[[6.2,9.28,12.2,2.65,1,6]]);
}
function chengdu(){
 avenue(0,.9,28.5,1.5);avenue(-1.1,0,1.4,21);
 section('宽窄巷子',()=>{neighborhood('chengdu',[[-7.8,-4.7,11.5,9.2,3,4],[6.6,-5.1,13.75,8.65,3,5],[-7.7,6.1,11.8,8.1,3,4]]);
 for(const x of [-3,0])column(x,.15,.9,.14,.14,2.03,stone,8);lowerRoof(-1.5,2.16,.9,4.20,1.2,.5,jade);
 });
 section('望江楼崇丽阁',()=>{const x=6.7,z=5.6;deck(x,z,6.5,6.2);
 hall(x,.39,z,3.5,3.18,1.15);hall(x,1.86,z,2.7,2.48,.91);
 for(let i=0;i<2;i++){const y=3.12+i*.83,r=1.47-i*.24;column(x,y,z,r*.72,r*.72,.55,red,8,Math.PI/8);column(x,y+.55,z,r*1.08,r*.50,.42,jade,8,Math.PI/8);}
 column(x,4.89,z,.19,.02,.52,brass,8);
 });
 for(let i=0;i<65;i++){const x=9.8+rand()*3.5,z=2.6+rand()*6.8;const h=1.1+rand()*1.0;column(x,.16,z,.03,.017,h,0x6b7950,4);for(let j=0;j<3;j++){const y=.48+j*.33;rod([x,y,z],[x+Math.sin(i)*.28,y+.24,z+Math.cos(i)*.24],.035,0x708056,4);}}
}
function gothic(x,y,z,w,d,h){
 block(x,y,z,w,h,d,0xb4a082);windows(x,y,z,w,h,d,4,3,true);cornice(x,y+h,z,w+.13,d+.13,ivory);
 for(const s of [-1,1])for(const q of [-1,1]){
 const xx=x+s*w*.47,zz=z+q*d*.47;column(xx,y,zz,.12,.12,h+.19,0xbca98a,6);
 column(xx,y+h+.19,zz,.14,.02,.58,0x726d62,6);}
}
function towerBridge(){
 const x=5.9,z=2.6;deck(x,z,2.0,15.9);
 for(const zz of [z-3.55,z+3.55]){
  block(x,.17,zz,2.85,.53,2.31,stone);archBlock(x,.73,zz,2.49,2.15,1.75,0xb6a389,.50);gothic(x,2.96,zz,2.08,1.56,1.93);
  lowerRoof(x,4.99,zz,2.08,1.55,.98,0x637780,false);
  for(const s of [-1,1])for(const q of [-1,1]){
    const xx=x+s*1.05,z1=zz+q*.73;column(xx,.73,z1,.21,.20,4.6,0xbbac95,8);
    column(xx,5.33,z1,.29,.015,.85,0x63747c,8);}
 }
 for(const s of [-1,1]){
  const xx=x+s*.89;
  block(xx,3.92,z,.20,.32,5.48,0x6d9399);block(xx,4.23,z,.23,.08,5.58,ivory);
  for(let i=0;i<12;i++)rod([xx,3.95,z-2.6+i*.45],[xx,4.22,z-2.15+i*.45],.031,ivory,4);
  for(const dir of [-1,1]){for(let i=0;i<10;i++){
   const u=i/10,v=(i+1)/10;const h=t=>.69+3.10*(1-t)**2;
   rod([xx,h(u),z+dir*(3.55+4.25*u)],[xx,h(v),z+dir*(3.55+4.25*v)],.066,0x6ba0af,6);
   rod([xx,.42,z+dir*(3.55+4.25*u)],[xx,h(u),z+dir*(3.55+4.25*u)],.027,0xbcc7ba,4);
  }}
 }
}
function clockTower(x,z){
 const w=1.65;gothic(x,.16,z,w,w,4.55);block(x,4.81,z,w+.12,1.27,w+.12,0x9c886a);
 for(let i=0;i<4;i++){const a=i*turn/4,n=[Math.sin(a),Math.cos(a)],t=[Math.cos(a),-Math.sin(a)];
  const at=(u,y,offset)=>[x+n[0]*offset+t[0]*u,y,z+n[1]*offset+t[1]*u];
  for(let k=0;k<20;k++){const a=k*turn/20,b=(k+1)*turn/20;
   tri(at(0,5.48,.901),at(Math.cos(a)*.47,5.48+Math.sin(a)*.47,.901),at(Math.cos(b)*.47,5.48+Math.sin(b)*.47,.901),0xf5d99b,true);}
  for(let k=0;k<12;k++){const t=k*turn/12;rod(at(Math.sin(t)*.34,5.48+Math.cos(t)*.34,.916),at(Math.sin(t)*.40,5.48+Math.cos(t)*.40,.916),.019,0x66513b,4);}
  rod(at(0,5.48,.93),at(-.19,5.68,.93),.031,0x443a32);rod(at(0,5.48,.93),at(.23,5.59,.93),.027,0x443a32);
 }
 cornice(x,6.09,z,2.03,2.03,ivory);column(x,6.19,z,1.24,.62,.92,0x515b61,4,Math.PI/4);
 column(x,7.11,z,.64,.48,.45,0xb6a283,4,Math.PI/4);column(x,7.56,z,.57,.035,1.12,0x525b61,4,Math.PI/4);column(x,8.68,z,.074,.012,.4,brass,5);
}
function ferris(x,z){
 const cy=3.16,r=2.63;for(let i=0;i<42;i++){const a=i*turn/42,b=(i+1)*turn/42,p=t=>[x+Math.cos(t)*r,cy+Math.sin(t)*r,z];
  rod(p(a),p(b),.046,0xc4c9bf,5);if(i%2===0){rod([x,cy,z-.18],p(a),.019,0xa4b0ab,3);const q=p(a);ellipsoid(q[0],q[1],q[2],.14,.088,.12,0x888f87,6,3);}}
 for(const j of [-1,1])rod([x+j*1.1,.15,z-.8],[x,cy,z],.11,ivory,7);
}
function london(){
 water(0,2.6,29.6,8);section('伦敦塔桥',towerBridge);
 section('伊丽莎白塔与威斯敏斯特宫',()=>{clockTower(-7,-3.1);gothic(-5.25,.15,-6.0,6.8,1.82,2.08);lowerRoof(-5.25,2.34,-6,6.8,1.87,.6,0x646a65,false);
 for(let i=0;i<8;i++){const x=-8.55+i*.91;column(x,.15,-4.94,.12,.10,2.38,ivory,5);column(x,2.53,-4.94,.12,0,.33,stone,5);}
 });section('伦敦眼',()=>ferris(-6.9,7.7));
 neighborhood('london',[[5.48,-7.4,15.45,5.9,2,6],[6.5,9.1,14.3,3.02,1,6],[-9.45,-9.45,8.2,2.7,1,4]]);
 for(let j=0;j<4;j++)boat(-11+j*3.7,2.5+(j%2)*1.46,.85);
 for(const x of [-4,1.35]){block(x,.15,-1.91,1.12,.46,.42,0x9b3a31);block(x,.36,-1.69,.97,.12,.02,0x667b7b);}
}
function latticeTower(x,z,h,base,painted){
 const fractions=[0,.085,.18,.29,.36,.47,.55,.67,.79,.90,.97],radii=[1,.79,.60,.44,.39,.30,.22,.15,.095,.055,.036];
 const cor=(i,k,j)=>[x+[-1,1,1,-1][k]*base*radii[i],.17+h*fractions[i],z+[-1,-1,1,1][k]*base*radii[i]];
 for(let i=0;i<fractions.length-1;i++){
  const metal=painted?(i===3||i===6||i===8?0xd9d4bc:0xb9563d):0x87715a;
  for(let k=0;k<4;k++){const j=(k+1)%4,a=cor(i,k),b=cor(i,j),c=cor(i+1,j),d=cor(i+1,k);
   rod(a,d,Math.max(.035,.123*(1-fractions[i])),metal,6);rod(a,b,.042,metal,4);
   rod(a,c,.042*(1-fractions[i])+.012,metal,4);rod(b,d,.042*(1-fractions[i])+.012,metal,4);
   if(i===0&&!painted){
    const point=(t)=>[a[0]+(b[0]-a[0])*t,.17+1.26*Math.sin(t*Math.PI),a[2]+(b[2]-a[2])*t];
    for(let j=0;j<12;j++)rod(point(j/12),point((j+1)/12),.091,metal,4);
   }
  }
  if(i===2||i===5||i===8){const w=radii[i]*base*2+.42;
   block(x,h*fractions[i]+.13,z,w,.20,w,painted?0xe1d7be:0x89735a);block(x,h*fractions[i]+.34,z,w-.12,.13,w-.12,painted?0x5a6967:0x504b42);}
 }
 column(x,h*.97+.17,z,.074,.02,h*.10,painted?0xaa513f:brass,8);
}
function paris(){
 water(0,5.35,29.55,4.05);archedBridge(.9,5.35,6.4,1.77,'z');
 section('埃菲尔铁塔',()=>{paving(-4.9,-.83,6.3,6.3);latticeTower(-4.9,-.83,9.5,2.19,false);});
 section('凯旋门',()=>{const x=7,z=-2.7;deck(x,z,5.45,4.22);archBlock(x,.37,z,3.65,2.95,1.89,0xc6b89d,.45);
 for(const side of [-1,1])for(const sign of [-1,1]){const xx=x+sign*1.32,zz=z+side*1.0;block(xx,.44,zz,.7,1.43,.07,0xb9ab91);
 for(let i=0;i<3;i++)block(xx+(i-1)*.17,.55,zz+side*.058,.105,.97,.07,0xd4c6a9);}
 for(let i=0;i<3;i++)cornice(x,3.37+i*.118,z,3.82+i*.10,1.97+i*.1,ivory);block(x,3.67,z,3.8,.48,2.12,0xbcae93);
 });
 neighborhood('paris',[[0,-8.1,27.4,4.7,2,9],[0,9.48,27.3,2.65,1,10],[-11.3,-.3,4.1,5.7,2,2]]);
 for(let i=0;i<6;i++)tree(-13.1+i*4.4,2.48,.89);boat(-6,5.2,.9);boat(7,5.68,.69);
}
function tokyo(){
 avenue(0,1,28,1.43);section('东京塔',()=>{paving(-6,-2.4,6.6,6.8);latticeTower(-6,-2.4,9.14,2.04,true);});
 section('浅草寺',()=>{deck(5.4,-3.65,8.8,7.2);hall(4.4,.4,-4.7,4.76,2.94,1.46,0x4d5552);hall(4.4,.38,-1.5,2.51,1.28,.96,0x525956);pagoda(9.1,-3.9,5,'wood')});
 neighborhood('tokyo',[[0,6.5,27.6,8.35,3,10],[0,-9.17,27.7,3.2,1,10],[-11.9,-3.7,2.77,6.63,3,1]]);
}
function statue(x,z){
 const copper=0x6e9890;
 for(let k=0;k<4;k++)block(x,.30+k*.16,z,2.48-k*.21,.18,2.22-k*.18,stone);
 block(x,.96,z,1.52,1.22,1.46,0xa39780);cornice(x,2.18,z,1.78,1.68,ivory);
 column(x,2.27,z,.61,.34,1.41,copper,12);column(x,3.68,z,.35,.42,.75,copper,10);
 for(let i=0;i<12;i++){const a=i*turn/12;rod([x+.59*Math.cos(a),2.3,z+.59*Math.sin(a)],[x+.35*Math.cos(a+.19),3.75,z+.35*Math.sin(a+.19)],.034,0x94b1a1,4);}
 ellipsoid(x,4.71,z,.245,.31,.24,copper);column(x,4.85,z,.29,.24,.13,copper,10);
 for(let i=0;i<7;i++){const a=i*turn/7;rod([x+.19*Math.cos(a),4.92,z+.19*Math.sin(a)],[x+.49*Math.cos(a),5.13,z+.49*Math.sin(a)],.036,0x84a89a,5)}
 rod([x-.31,4.18,z],[x-.66,4.89,z+.08],.135,copper,7);rod([x-.66,4.89,z+.08],[x-.78,5.48,z+.08],.095,copper,7);
 column(x-.79,5.42,z+.08,.10,.18,.24,copper,8);ellipsoid(x-.78,5.83,z+.08,.12,.22,.11,0xe2b16a,7,4);
 rod([x+.37,4.21,z],[x+.47,3.76,z+.18],.13,copper,7);block(x+.46,3.64,z+.24,.29,.59,.13,0x83a299);
}
function newyork(){
 water(-8.1,3.4,12.2,14.8);deck(-7.3,5.25,5.75,4.45);
 section('自由女神像',()=>statue(-7.3,5.25));section('帝国大厦',()=>{const x=2.7,z=-.8;
 for(const [y,w,d,h] of [[.16,3.22,2.87,1.44],[1.60,2.72,2.28,1.03],[2.63,2.03,1.83,3.18],[5.81,1.57,1.43,1.18],[6.99,1.18,1.04,.69]]){
  block(x,y,z,w,h,d,0xb6ad9a);windows(x,y,z,w,h,d,6,Math.max(1,Math.floor(h/.39)));
  for(let i=0;i<7;i++)for(const s of [-1,1])block(x+(i-3)*w*.14,y,z+s*d/2,.061,h,.07,0xd1c6ab);
  cornice(x,y+h,z,w+.05,d+.05,0xbeb598);
 }
 column(x,7.73,z,.47,.31,.60,0xa4a69b,10);column(x,8.33,z,.22,.12,.77,0xb9b9a7,9);column(x,9.1,z,.066,.015,.92,ivory,7);
 });
 for(let i=0;i<4;i++)for(let j=0;j<3;j++){const x=6.7+i*1.85,z=-7.46+j*3; towerBlock(x,z,1.39,1.65,2.42+rand()*3.15,pick([0xb09d87,0x9c9c91,0x919d9d]),true);}
 neighborhood('newyork',[[-5.8,-8.2,15.2,3.9,2,6],[3.1,8.7,8.5,3.7,2,4]]);
 block(9.8,.14,6.3,6.1,.09,7.6,0x748165);for(let i=0;i<24;i++)tree(7.1+rand()*5.2,2.9+rand()*6.7,.81);
 boat(-11.55,2.3,1.0);
}
function shell(x,z,h,len,width,dir){
 const p=(t,u)=>{const w=Math.sin(Math.PI*t)*width*(1-.39*t);return[x+dir*len*(t-.5),.46+h*Math.pow(t,.90)*(1-u*u*.85),z+w*u]};
 for(let i=0;i<12;i++)for(let j=0;j<12;j++){const a=i/12,b=(i+1)/12,c=j/6-1,d=(j+1)/6-1;quad(p(a,c),p(b,c),p(b,d),p(a,d),j%3?0xe2ddc9:0xd8d4c3);}
 for(let j=0;j<=8;j++){let u=j/4-1;for(let i=0;i<10;i++)rod(p(i/10,u),p((i+1)/10,u),.022,ivory,3);}
}
function sydney(){
 water(0,0,29.55,22.4);deck(-4.65,3.65,11.7,7.5);deck(3.8,-7.4,19.6,6.8);
 section('悉尼歌剧院',()=>{const x=-4.65,z=3.2;
 for(let i=0;i<3;i++)block(x,.37+i*.14,z,7.83-i*.37,.14,4.86-i*.22,0xc6b69c);
 for(const q of [-1,1]){shell(x-1.8,z+q*1.11,2.85,2.64,.88,-1);shell(x+.27,z+q*1.04,3.64,3.15,1.02,1);shell(x+2.25,z+q*.82,2.38,2.15,.77,1);}
 });
 section('悉尼海港大桥',()=>{const z=-2.69,x=4.2;block(x,1.57,z,17.3,.23,1.45,0x5e6b67);
 for(const side of [-1,1]){const zz=z+side*.68;
  const p=(t,d)=>[x-7.1+14.2*t,1.83+Math.sin(Math.PI*t)*(d?3.15:2.49),zz];
  for(let i=0;i<24;i++){const a=i/24,b=(i+1)/24;rod(p(a,1),p(b,1),.085,0x525f5a,6);rod(p(a,0),p(b,0),.067,0x53625c,5);
   rod(p(a,0),p(b,1),.038,0x67746c,4);if(i%2===0)rod([p(a,0)[0],1.78,zz],p(a,0),.033,0x67736b,4);}
  for(const sign of [-1,1]){const xx=x+sign*7.5;block(xx,.20,zz,.74,2.72,.53,stone);cornice(xx,2.93,zz,.85,.64,ivory);}
 }
 });
 neighborhood('sydney',[[3.55,-8.85,17.22,2.43,1,7]]);for(let i=0;i<6;i++)boat(-12+i*4.1,8.9-i%2*1.34,.69);
}
function singapore(){
 water(-3.2,3,21.7,14.9);deck(-6.1,-3.55,12.6,6.58);
 section('滨海湾金沙',()=>{const z=-4.6;
  for(const x of [1.7,5.14,8.58]){towerBlock(x,z,1.48,2.67,6.16,0xc2bca9);for(let j=0;j<16;j++){
   const t=j/16,dx=.68*(1-t)*(1-t);block(x+.6+dx,.17+t*6.16,z,.43,.39,2.73,0xb0b4a8);}
  }
  const x=5.15;for(let i=0;i<30;i++){const u=(i+.5)/30,w=1.12*Math.sqrt(Math.max(0,1-(2*u-1)**2));block(x+(u-.5)*11.94,6.36,z,.42,.38,2*w,0xccc0a7);
   block(x+(u-.5)*11.94,6.75,z,.41,.055,w*1.55,0x70876b);}
 });
 section('擎天树丛',()=>{for(const [x,z,h] of [[-9,-4,3.5],[-6.5,-4.7,4.7],[-3.55,-4,3.53],[-8.2,-1.9,2.8],[-4.8,-1.9,3.25]]){
  column(x,.36,z,.29,.14,h*.69,0x856a6d,10);for(let i=0;i<14;i++){const a=i*turn/14,r=h*.29;
   rod([x+Math.cos(a)*.18,.5,z+Math.sin(a)*.18],[x+Math.cos(a+.25)*.27,h*.70,z+Math.sin(a+.25)*.27],.039,0x887280,4);
   rod([x+Math.cos(a+.25)*.27,h*.70,z+Math.sin(a+.25)*.27],[x+Math.cos(a)*r,h,z+Math.sin(a)*r],.044,0xa57c88,4);
   rod([x+Math.cos(a)*r,h,z+Math.sin(a)*r],[x+Math.cos(a+turn/14)*r,h,z+Math.sin(a+turn/14)*r],.040,0x956f7d,4);}
 }});
 neighborhood('singapore',[[0,-9.1,26.5,2.72,1,9],[11,4.65,5.15,11.9,4,2]]);for(let i=0;i<4;i++)boat(-9.5+i*3.6,5.82-i%2*2.0,.72);
}
function generic(){water(-9.2,2.9,8.15,14.5);archedBridge(-9.2,3.9,8.8,.98);
 neighborhood('generic',[[4.6,-1.6,17.5,15.8,4,6],[-8.05,-8.4,11.35,3.97,2,4],[1.36,8.82,22.5,3.65,1,8]]);
}
function riverfrontBlocks(){
 for(const x of [-11,-8,-5,1,4,7,10]){
  towerBlock(x,-8,1.8,2,1.5+rand()*2.6,pick([0x929c9c,0x8c999a,0xb3aaa0]));
  for(let z=5;z<10;z+=2.1)tree(x,z,.75);
 }
 avenue(0,-4.5,28,1.1);
}
function guangzhou(){
 water(0,3.4,29.6,5.2);riverfrontBlocks();
 section('广州塔',()=>{
  const x=5,z=-1,height=9.7,levels=19,sides=18;
  const ring=(level,i)=>{
   const t=level/levels,a=i*turn/sides+t*.85;
   const radius=.54+1.08*Math.pow(Math.abs(t-.48)*2,1.5);
   return [x+Math.cos(a)*radius,.18+t*height,z+Math.sin(a)*radius];
  };
  for(let j=0;j<levels;j++)for(let i=0;i<sides;i++){
   rod(ring(j,i),ring(j+1,i),.037,0xbbb8b2,4);
   if(j%2===0)rod(ring(j,i),ring(j,i+1),.027,0xa3b0b0,4);
  }
  column(x,9.83,z,.35,.28,.33,0xa1afb0,18);
  column(x,10.16,z,.07,.025,1.1,0xc7c6b4,8);
  deck(x,z,4.7,4.7);
 });
 section('珠江新城',()=>{
  towerBlock(-4,-2.3,2.3,2.2,7.2,0x8d9ca0);
  column(-8,.16,-2.4,1.05,.73,6.6,0x829da4,18);
  for(let j=0;j<14;j++)column(-8,.2+j*.45,-2.4,1.07-j*.021,1.07-j*.021,.045,0xadb7b5,18);
 });
 for(const x of [-7,0,7])boat(x,3.2,.7);
}
function shenzhen(){
 riverfrontBlocks();avenue(0,2.3,28,1.5);
 section('平安金融中心',()=>{
  const x=-4,z=-.7;
  column(x,.16,z,1.6,1.18,8.7,0x9caaac,8,Math.PI/8);
  column(x,8.86,z,1.18,.09,2.4,0xa8b7b8,8,Math.PI/8);
  for(let i=0;i<8;i++){
   const a=Math.PI/8+i*turn/8;
   rod([x+Math.cos(a)*1.6,.2,z+Math.sin(a)*1.6],[x+Math.cos(a)*1.18,8.86,z+Math.sin(a)*1.18],.045,0xc7c9bf,5);
  }
  for(let y=.6;y<8.5;y+=.39)column(x,y,z,1.6-(y/8.7)*.42,1.6-(y/8.7)*.42,.028,0x506f7c,8,Math.PI/8);
  deck(x,z,5,5);
 });
 section('深圳市民中心',()=>{
  const x=6,z=2;
  block(x,.16,z,8.7,1.7,3.1,0xbca98a);windows(x,.16,z,8.7,1.7,3.1,12,3);
  for(let i=0;i<22;i++){
   const xx=-5+i*.47,y=2.1+.05*xx*xx;
   block(x+xx,y,z,.52,.12,3.85,0x9b3f32);
  }
 });
}
function wuhan(){
 water(1,5.8,29.5,6);riverfrontBlocks();
 section('黄鹤楼',()=>{
  const x=-5,z=-.6;deck(x,z,7.4,6.5);
  for(let j=0;j<5;j++){
   const w=5.1-j*.55,d=4.3-j*.47,y=.42+j*1.11;
   hall(x,y,z,w,d,.78,0xb49b65,0xc1a16b);
   cornice(x,y+.62,z,w+.35,d+.35,ivory);
  }
  column(x,6.6,z,.14,.02,.55,brass,8);
 });
 section('武汉长江大桥',()=>{
  const x=5,z=5.6;
  block(x,1.85,z,16,.28,1.65,0x8d928a);
  for(let i=-2;i<=2;i++){
   const xx=x+i*3.0;block(xx,.2,z,.5,1.7,.9,0x9b998c);
   rod([xx,1.96,z-.65],[xx+2.9,3,z-.65],.045,0x757c73,4);
   rod([xx,3,z-.65],[xx+2.9,1.96,z-.65],.045,0x757c73,4);
  }
 });
}
function chongqing(){
 water(0,7.6,29.6,6.6);avenue(0,3.5,28,1.1);
 section('洪崖洞',()=>{
  for(let tier=0;tier<4;tier++){
   const z=-4.1+tier*1.65,y=.16+(3-tier)*.75;
   block(-4,y-.15,z,15,.8,2,0x777468);
   for(let i=0;i<5;i++){
    const x=-10+i*3.05;hall(x,y+.5,z,2.8,1.7,1.3,0x625d4d,0x976b46);
    for(const dx of [-.85,0,.85])column(x+dx,y,z+.75,.035,.035,1.8,0xa78254,5);
    block(x,y+1.08,z+.91,2.35,.12,.025,0xe2b16a,true);
   }
  }
 });
 section('解放碑',()=>{
  const x=7,z=-.4;deck(x,z,3.9,3.9);
  column(x,.38,z,.8,.74,3.5,0xd1c8b2,8,Math.PI/8);
  column(x,3.88,z,.84,.84,.65,0xe3dbc7,8,Math.PI/8);
  for(const dx of [-1,1])ellipsoid(x+dx*.78,4.2,z,.022,.23,.23,0x58635e,10,5);
  column(x,4.53,z,.75,.05,.9,0xa7a18a,8,Math.PI/8);
 });
 for(const [x,z,h] of [[4,-8,5],[7,-7,6.2],[10,-7,4.5],[12,-3,4.3]])towerBlock(x,z,2,2,h,0x8a999d);
 for(let i=0;i<4;i++)boat(-9+i*5,7.2,.9);
}
function nanjing(){
 neighborhood('xian',[[-8.4,6.5,10,4.5,2,4],[8,7.1,9.5,3.8,1,4]]);
 section('中山陵',()=>{
  const x=-5,z=-1.5;
  for(let j=0;j<17;j++)block(x,.15+j*.07,z+5-j*.35,4.4,.075,.4,0xc6bfae);
  block(x,.16,z-1.2,6.7,1.22,5.7,0x9d9d8a);
  hall(x,1.4,z-2.3,5.4,3.7,1.45,0x385e7b,0xd4cfbd);
  for(const dx of [-2,2])tree(x+dx,z+3.5,1.1);
 });
 section('紫峰大厦',()=>{
  const x=7,z=-3.5;towerBlock(x,z,2.2,2.4,7.4,0x8e9fa0,true);
  column(x,7.56,z,1.2,.72,1.4,0x8e9fa0,4,Math.PI/4);
  column(x,8.96,z,.65,.05,1.6,0xb1bfbc,4,Math.PI/4);
 });
 avenue(0,3.6,28,1.3);for(let z=-8;z<9;z+=1.4)tree(.4,z,.8);
}
function hongkong(){
 water(0,5.1,29.6,9.9);
 section('中银大厦',()=>{
  const x=-3,z=-3;
  towerBlock(x,z,2.7,2.7,7.7,0x8cabb4);
  column(x,7.86,z,1.9,0,2.5,0x9cbbc1,4,Math.PI/4);
  for(const side of [-1,1]){
   const zz=z+side*1.37;
   for(let i=0;i<3;i++){
    const y=.3+i*2.5;
    rod([x-1.37,y,zz],[x+1.37,y+2.4,zz],.058,0xd3d3c7,4);
    rod([x+1.37,y,zz],[x-1.37,y+2.4,zz],.058,0xd3d3c7,4);
   }
  }
  for(const dx of [-.65,.65])column(x+dx,9.6,z,.025,.018,2.0,0xc8d2cd,5);
 });
 section('香港国际金融中心',()=>{
  const x=7,z=-4.2;column(x,.16,z,1.35,1.06,9,0x98a9ac,8,Math.PI/8);
  column(x,9.16,z,1.06,.86,.85,0x7b8f95,8,Math.PI/8);
  for(let i=0;i<8;i++){const a=i*turn/8+Math.PI/8;rod([x+Math.cos(a)*.86,10.01,z+Math.sin(a)*.86],[x+Math.cos(a)*.84,10.65,z+Math.sin(a)*.84],.048,0x9baea9,4);}
 });
 for(const [x,z,h] of [[-11,-4,3.2],[-8,-6,5],[1,-8,5.8],[10,-8,6.2],[12,-4,4]])towerBlock(x,z,1.7,2,h,0x969d98);
 for(const x of [-8,1,8])boat(x,4.7,.9);
}
function dubai(){
 water(-7,5.4,14,10.5);riverfrontBlocks();
 section('哈利法塔',()=>{
  const x=5,z=-2;
  for(let j=0;j<12;j++){
   const r=1.9-j*.125,y=.16+j*.75;
   column(x,y,z,r,r*.96,.76,pick([0x9fb6ba,0x93acb2]),12);
   column(x,y+.48,z,r+.025,r+.025,.035,0xced3c9,12);
   if(j<7)for(let i=0;i<3;i++){const a=i*turn/3;column(x+Math.cos(a)*r*.8,y,z+Math.sin(a)*r*.8,r*.45,r*.4,.74,0x8fa7ae,10);}
  }
  column(x,9.16,z,.4,.13,1.8,0x9ab3bb,10);column(x,10.96,z,.10,.015,1.5,0xc8d0c5,6);
 });
 section('帆船酒店',()=>{
  const x=-7,z=4;deck(x,z,5.6,4.8);
  const front=[x,.3,z+1],top=[x,6.7,z-.2],back=[x,.3,z-2];
  tri(front,top,back,0xd1d7c9);tri([x+.45,.3,z+1],[x+.45,.3,z-2],[x+.45,6.7,z-.2],0xa3bac0);
  for(let i=0;i<16;i++){
   const t=i/15,y=.4+t*6.1,r=Math.sin(t*Math.PI)*1.5;
   rod([x-.1,y,z-.2-r],[x-.1,y,z+.7],.035,0x8fa8ad,4);
  }
  rod(front,top,.13,0xe1ded0,7);rod(back,top,.13,0xc0cec9,7);
  column(x,5.3,z+1.1,.74,.74,.1,0xa4b7ac,20);
 });
}
function sanfrancisco(){
 water(0,2.7,29.6,15);
 section('金门大桥',()=>{
  const red=0xa64f39,z=1.6;block(0,2.5,z,28,.22,1.8,0x786d59);
  for(const x of [-7.5,7.5]){
   for(const side of [-1,1])block(x,.2,z+side*.68,.48,7.2,.45,red);
   for(const y of [3.3,5.3,7])block(x-.02,y,z,.51,.3,1.7,red);
  }
  for(const side of [-1,1]){
   let previous=null;
   for(let i=0;i<=60;i++){
    const x=-14+i*28/60,y=Math.abs(x)<=7.5?3.3+3.8*(x/7.5)**2:7.1-(Math.abs(x)-7.5)*.57;
    const point=[x,y,z+side*.77];if(previous)rod(previous,point,.055,red,5);
    if(i%2===0)rod([x,2.65,z+side*.77],point,.018,0xb27e61,4);
    previous=point;
   }
  }
 });
 section('彩绘女士建筑群',()=>{
  for(let i=0;i<6;i++)oldHouse(-9+i*2.5,-7.3,2.1,1.75,1.7+i*.09,'london');
 });
 for(let i=0;i<7;i++)tree(-12+i*3.5,9.8,.9);
}

const builders={guangzhou,shenzhen,wuhan,chongqing,nanjing,hongkong,dubai,sanfrancisco,xian,fuzhou,beijing,xiamen,shanghai,hangzhou,chengdu,london,paris,tokyo,newyork,sydney,singapore};
function findCity(c){
 return window.CITY_SCENES.find(s=>Math.hypot(s.latitude-c.latitude,(s.longitude-c.longitude)*Math.cos(c.latitude*Math.PI/180))<.18);
}

const linearColor=new Map(),tempColor=new T.Color();
let drawList=[];
function addGeometry(verts,cols,title,glow){
 if(!cols.length)return;
 const pos=new Float32Array(verts),colors=new Float32Array(pos.length);
 const normals=new Float32Array(cols.length*3);
 for(let i=0;i<cols.length;i++){
  const off=i*9,idx=i*3,hex=cols[i];if(!linearColor.has(hex)){tempColor.setHex(hex);linearColor.set(hex,[tempColor.r,tempColor.g,tempColor.b])}
  const lin=linearColor.get(hex);for(let v=0;v<3;v++)colors.set(lin,off+v*3);
  const ax=pos[off+3]-pos[off],ay=pos[off+4]-pos[off+1],az=pos[off+5]-pos[off+2],bx=pos[off+6]-pos[off],by=pos[off+7]-pos[off+1],bz=pos[off+8]-pos[off+2];
  let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,inv=1/(Math.hypot(nx,ny,nz)||1);
  normals[idx]=nx*inv;normals[idx+1]=ny*inv;normals[idx+2]=nz*inv;
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('color',new T.BufferAttribute(colors,3));geo.computeVertexNormals();
 const item=new T.Mesh(geo,glow?lamps:material);item.userData.title=title;item.castShadow=!glow;item.receiveShadow=!glow;world.add(item);
 if(software)drawList.push({pos,normals,cols:Uint32Array.from(cols),glow});
}
let focusTarget=new T.Vector3(0,1.92,0),cameraTarget=new T.Vector3(0,1.92,0),focusSpan=16.2;
function rebuild(c){
 world.traverse(o=>o.geometry?.dispose());world.clear();drawList=[];pieces=[];seed=Math.abs(Math.round(c.latitude*1000+c.longitude*100))||1;
 cloudFactor=1;const known=findCity(c);
 document.body.classList.toggle('sky-only',!known);
 if(known)section('',()=>{plinth();builders[known.scene]();});
 for(const p of pieces){addGeometry(p.verts,p.cols,p.title,false);addGeometry(p.glowVerts,p.glowCols,p.title,true)}pieces=[];
 heading=.559;tilt=.559;zoom=1;focusSpan=16.2;focusTarget.set(0,1.92,0);dirty=true;
 const label=document.getElementById('sceneStatus');
 if(label)label.textContent=known?known.landmarks:'';
 document.dispatchEvent(new CustomEvent('scene-matched',{detail:known||null}));
 document.dispatchEvent(new CustomEvent('scene-landmarks',{detail:[...new Set(world.children.map(o=>o.userData.title).filter(Boolean))]}));
}
document.addEventListener('city-change',e=>rebuild(e.detail));
document.addEventListener('landmark-focus',e=>{
 const objects=world.children.filter(o=>o.userData.title===e.detail);
 if(!objects.length)return;
 const bounds=new T.Box3();for(const object of objects)bounds.union(new T.Box3().setFromObject(object));
 bounds.getCenter(focusTarget);const size=bounds.getSize(new T.Vector3());
 focusSpan=Math.max(5.8,Math.hypot(size.x,size.z)*.78,size.y*1.1);
 zoom=1;rotating=false;document.getElementById('rotateScene').classList.remove('active');dirty=true;
});
let cloudFactor=1;
document.addEventListener('weather-update',e=>{const code=e.detail.weather_code;cloudFactor=code===3?.75:code>=45?.62:code===2?.88:1;setLighting(lastLighting)});
let lastLighting={};
function setLighting({phase:value='day',altitude,azimuth}={}){
 lastLighting={phase:value,altitude,azimuth};phase=value;
 const dusk=value==='dawn'||value==='dusk'||value==='sunset'||value==='sunrise'||value==='twilight',night=value==='night';
 const az=Number.isFinite(azimuth)?azimuth*Math.PI/180:-.94;
 const el=Number.isFinite(altitude)?Math.max(night?18:5,Math.min(85,altitude))*Math.PI/180:(night?.6:dusk?.24:.91);
 solarDirection=[Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el)];
 sun.position.set(...solarDirection).multiplyScalar(46);
 sun.color.setHex(night?0x9fb9e4:dusk?0xffb473:0xffe3b4);
 sun.intensity=(night?1.04:dusk?2.05:2.18)*cloudFactor;hemi.intensity=night?.69:dusk?.94:1.28;
 hemi.color.setHex(night?0x9faed5:dusk?0xe1c7be:0xf7f1dc);
 tint=night?[.65,.75,.97]:dusk?[1,.84,.68]:[1,.98,.93];ambient=night?.46:dusk?.54:.65;litGain=night?1:dusk?.7:0;
 lamps.color.setScalar(night?1.13:dusk?.95:.74);
 dirty=true;
}
document.addEventListener('scene-lighting',e=>setLighting(e.detail));
setLighting();
let width=1,height=1,imageData,depth;
function resize(){
 width=host.clientWidth||1;height=host.clientHeight||1;
 if(software){const scale=Math.min(1,1050/width,710/height);fallbackCanvas.width=Math.max(1,Math.round(width*scale));fallbackCanvas.height=Math.max(1,Math.round(height*scale));
  fallbackCanvas.style.width='100%';fallbackCanvas.style.height='100%';imageData=fallbackContext.createImageData(fallbackCanvas.width,fallbackCanvas.height);depth=new Float32Array(fallbackCanvas.width*fallbackCanvas.height);
 }else renderer.setSize(width,height);
 dirty=true;
}
new ResizeObserver(resize).observe(host);resize();
function paintSoftware(){
 // A small depth buffer keeps cornices, bridge openings and torches in the correct order, including during orbit.
 const W=fallbackCanvas.width,H=fallbackCanvas.height,rgba=imageData.data;rgba.fill(0);depth.fill(Infinity);
 const m=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
 const sx=W*.5,sy=H*.5,eye=[Math.sin(heading)*Math.cos(tilt),Math.sin(tilt),Math.cos(heading)*Math.cos(tilt)];
 for(const {pos,normals,cols,glow} of drawList)for(let i=0;i<cols.length;i++){
  const o=i*9;let x=pos[o],y=pos[o+1],z=pos[o+2];
  const ax=(m[0]*x+m[4]*y+m[8]*z+m[12]+1)*sx,ay=(1-m[1]*x-m[5]*y-m[9]*z-m[13])*sy,az=m[2]*x+m[6]*y+m[10]*z+m[14];
  x=pos[o+3];y=pos[o+4];z=pos[o+5];
  const bx=(m[0]*x+m[4]*y+m[8]*z+m[12]+1)*sx,by=(1-m[1]*x-m[5]*y-m[9]*z-m[13])*sy,bz=m[2]*x+m[6]*y+m[10]*z+m[14];
  x=pos[o+6];y=pos[o+7];z=pos[o+8];
  const cx=(m[0]*x+m[4]*y+m[8]*z+m[12]+1)*sx,cy=(1-m[1]*x-m[5]*y-m[9]*z-m[13])*sy,cz=m[2]*x+m[6]*y+m[10]*z+m[14];
  const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(det)<.05)continue;
  const xmin=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),xmax=Math.min(W-1,Math.floor(Math.max(ax,bx,cx)-.5));
  const ymin=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),ymax=Math.min(H-1,Math.floor(Math.max(ay,by,cy)-.5));
  if(xmax<xmin||ymax<ymin)continue;
  const k=i*3,nx=normals[k],ny=normals[k+1],nz=normals[k+2],sign=(nx*eye[0]+ny*eye[1]+nz*eye[2])<0?-1:1;
  const incidence=Math.max(0,(nx*solarDirection[0]+ny*solarDirection[1]+nz*solarDirection[2])*sign);
  const light=ambient+.51*incidence+.075*Math.max(0,ny*sign);const color=cols[i],r=color>>16&255,g=color>>8&255,b=color&255;
  const r1=glow?r*(.8+.28*litGain):r*light*tint[0],g1=glow?g*(.8+.22*litGain):g*light*tint[1],b1=glow?b*.86:b*light*tint[2];
  for(let py=ymin;py<=ymax;py++){const dy=py+.5-cy;
   for(let px=xmin;px<=xmax;px++){const dx=px+.5-cx,wa=((by-cy)*dx+(cx-bx)*dy)/det,wb=((cy-ay)*dx+(ax-cx)*dy)/det,wc=1-wa-wb;
    if(wa<-.00001||wb<-.00001||wc<-.00001)continue;
    const idx=py*W+px,d=wa*az+wb*bz+wc*cz;if(d>=depth[idx])continue;depth[idx]=d;const j=idx*4;rgba[j]=r1;rgba[j+1]=g1;rgba[j+2]=b1;rgba[j+3]=255;
   }
  }
 }
 fallbackContext.putImageData(imageData,0,0);
}
let pointer=null,lastX=0,lastY=0,moved=0,pickRay=new T.Raycaster();
surface.addEventListener('pointerdown',e=>{if(pointer!==null)return;pointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;moved=0;surface.setPointerCapture?.(pointer)});
surface.addEventListener('pointermove',e=>{if(pointer!==e.pointerId)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;moved+=Math.abs(dx)+Math.abs(dy);heading-=dx*.006;tilt=Math.min(1.18,Math.max(.26,tilt+dy*.004));lastX=e.clientX;lastY=e.clientY;dirty=true;});
surface.addEventListener('pointerup',e=>{if(pointer!==e.pointerId)return;pointer=null;
 if(moved>5)return;if(document.body.classList.contains('baked-view')){document.getElementById('openGuide').click();return;}const r=surface.getBoundingClientRect();pickRay.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
 for(const hit of pickRay.intersectObjects(world.children)){if(hit.object.userData.title){document.dispatchEvent(new CustomEvent('landmark-click',{detail:hit.object.userData.title}));return;}}
});
surface.addEventListener('pointercancel',()=>{pointer=null});
function setZoom(factor){zoom=Math.max(.59,Math.min(1.72,zoom*factor));dirty=true}
surface.addEventListener('wheel',e=>{e.preventDefault();setZoom(Math.exp(e.deltaY*.0007))},{passive:false});
document.getElementById('resetScene').onclick=()=>{heading=.559;tilt=.559;zoom=1;focusSpan=16.2;focusTarget.set(0,1.92,0);document.body.classList.remove('focused-landmark');document.getElementById('overview').hidden=true;dirty=true};
document.getElementById('rotateScene').onclick=e=>{rotating=!rotating;e.currentTarget.classList.toggle('active',rotating);dirty=true};
document.getElementById('zoomIn').onclick=()=>setZoom(.88);document.getElementById('zoomOut').onclick=()=>setZoom(1.13);
let last=0,wasBaked=false;
function tick(t){
 requestAnimationFrame(tick);if(document.hidden)return;
 const baked=document.body.classList.contains('baked-view');if(wasBaked!==baked){dirty=true;wasBaked=baked}
 if(baked){last=t;return}
 const moving=cameraTarget.distanceTo(focusTarget)>.015;
 if(t-last<(software?72:26)||(!dirty&&!rotating&&!moving))return;
 if(rotating&&pointer===null)heading+=Math.min((t-last)/1000,.12)*.085;last=t;dirty=false;
 const aspect=width/height,half=Math.max(focusSpan*.54,focusSpan/aspect)*zoom;camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
 cameraTarget.lerp(focusTarget,matchMedia('(prefers-reduced-motion: reduce)').matches?1:.24);camera.position.set(cameraTarget.x+55*Math.sin(heading)*Math.cos(tilt),cameraTarget.y+55*Math.sin(tilt),cameraTarget.z+55*Math.cos(heading)*Math.cos(tilt));camera.lookAt(cameraTarget);camera.updateMatrixWorld();
 if(software)paintSoftware();else renderer.render(scene,camera);
}
requestAnimationFrame(tick);window.weatherSceneReady=true;document.dispatchEvent(new Event('scene-ready'));
