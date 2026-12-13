const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const nodes=new Map();function node(id){if(!nodes.has(id))nodes.set(id,{textContent:'',innerHTML:'',value:'',style:{},classList:{toggle(){},add(){},remove(){},contains(){return false}},addEventListener(){},replaceChildren(){},scrollIntoView(){},showModal(){},close(){},focus(){}});return nodes.get(id)}
const ctx=vm.createContext({console,Date,Intl,URLSearchParams,URL,Blob,setTimeout,clearTimeout,AbortSignal,document:{getElementById:node,body:node('body'),addEventListener(){}},window:{addEventListener(){},scrollTo(){}},location:{search:'',origin:'https://example.test'},localStorage:{getItem(){return null},setItem(){}},navigator:{},parent:{},alert(){},fetch(){throw Error('Unexpected fetch')}});
// Only test rendering and data handling here. OpenCC is loaded separately in the browser.
ctx.simplifyChinese = text => text;
vm.runInContext(fs.readFileSync(path.join(__dirname,'../ruoyi-ui/public/weather/cities.js'),'utf8'),ctx);
let code=fs.readFileSync(path.join(__dirname,'../ruoyi-ui/public/weather/app.js'),'utf8');code=code.slice(0,code.lastIndexOf('(async()=>'));
vm.runInContext(code,ctx);ctx.fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'forecast-fixture.json'),'utf8'));
vm.runInContext('data=fixture;render()',ctx);assert.equal((node('forecast').innerHTML.match(/class="day-row"/g)||[]).length,7);assert(node('chart').innerHTML.includes('<svg'));console.log('PASS default: 7 days + chart from real fixture');
vm.runInContext('days=16;renderForecast()',ctx);assert.equal((node('forecast').innerHTML.match(/class="day-row"/g)||[]).length,16);console.log('PASS 16-day switch');
assert.equal(vm.runInContext('temp(null)',ctx),'--');assert.equal(vm.runInContext('fahrenheit=true;temp(0)',ctx),32);assert.equal(vm.runInContext('fahrenheit=false;temp(21.7)',ctx),22);console.log('PASS unit conversion and missing-data markers');
assert.equal(vm.runInContext('addDate("2024-02-28",1)',ctx),'2024-02-29');assert.equal(vm.runInContext('escape("<img onerror=x>")',ctx),'&lt;img onerror=x&gt;');console.log('PASS leap day and search-result escaping');
(async()=>{
 await vm.runInContext('api=async()=>{throw Error("offline")};load()',ctx);
 assert.equal(node('temperature').textContent,'--');assert(node('status').textContent.includes('暂时无法'));console.log('PASS failed API clears previous city readings');
 vm.runInContext('api=async()=>fixture',ctx);
 node('date').value='2035-01-01';await vm.runInContext('queryDate()',ctx);assert(node('dateResult').innerHTML.includes('请选择'));console.log('PASS future date boundary');
})().catch(e=>{console.error(e);process.exitCode=1});
