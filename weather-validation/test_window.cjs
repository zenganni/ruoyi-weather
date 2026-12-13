const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(require('path').join(__dirname,'../ruoyi-ui/public/weather/v2.js'),'utf8');
const fn=src.slice(src.indexOf('function computeWindow('),src.indexOf('function renderGuide('));
const context=vm.createContext({Date});vm.runInContext(fn,context);
const h={time:[],temperature_2m:[],wind_speed_10m:[],precipitation:[]};
for(let i=0;i<72;i++){h.time.push(new Date(Date.UTC(2026,11,1,i)).toISOString().slice(0,16));h.temperature_2m.push(i<36?10:21);h.wind_speed_10m.push(5);h.precipitation.push(0)}
context.h=h;const best=vm.runInContext("computeWindow(h,'2026-12-01T12:00')",context);assert(best.start<='2026-12-02T12:00'&&best.end<='2026-12-02T12:00');assert.equal(vm.runInContext("computeWindow({time:['2026-12-01T15:00']},'2026-12-01T12:00')",context),null);console.log('PASS departure window stays within next 24 hours and refuses incomplete precipitation data');
