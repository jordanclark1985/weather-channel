// Run with node tools/check-sky.mjs. No network or browser dependencies.
import vm from 'node:vm';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const noop=()=>{};
const ctx=new Proxy({createRadialGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop});
const canvas={clientWidth:1280,clientHeight:540,getContext:()=>ctx};
const scene={},select={add:noop,value:'0'};
let depth=0;
const app=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const env={
 $:id=>({qparticles:canvas,qscene:scene,qsample:select})[id],
 Option:class {}, window:{matchMedia:()=>({matches:true})},document:{hidden:false},
 MIN:60000,metric:false,page:'local',wxAt:10000,hourNow:()=>depth
};
vm.runInNewContext(app.match(/function wetKind[^\n]+/)[0]+'\n'+fs.readFileSync(new URL('../src/sky.js',import.meta.url),'utf8'),env);
function check(code,expected,day=true,now=10000){
 env.sky.update({weather_code:code,is_day:day,wind_speed_10m:10,wind_direction_10m:210},{},now);
 assert.equal(scene.className,expected,'Weather code '+code);
}
for(const c of [0,1,2]){check(c,'day');check(c,'night',false)}
for(const c of [3,51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]){check(c,'cloud');check(c,'cloud dim',false)}
for(const c of [71,73,75,77,85,86]){check(c,'winter');check(c,'winter dim',false)}
for(const c of [45,48])check(c,'cloud mist');
depth=.02;check(0,'winter');check(75,'',true,2000000);
env.page='scenes';select.value='4';check(0,'cloud');
env.page='radar';check(0,'');
console.log('Weather scene checks passed');
