/* Written without ?. and ?? so older smart-TV browsers can run it. */
(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var MIN=60000;
/* Shown until a screen has its own saved location. This file is public: keep it to town level. */
var DEFAULT_PLACE={name:'La Crescent',lat:43.828,lon:-91.304,country:'US'};
var SEGMENT_MS=14000, WEATHER_MS=5*MIN, CITY_MS=15*MIN, TEXT_MS=10*MIN, FUTURE_MS=10*MIN, ALERT_MS=MIN, RADAR_MS=2*MIN, TICKER_REM_PER_SEC=11;
var params=new URLSearchParams(location.search);
var store={get:function(k){try{return JSON.parse(localStorage.getItem('wx.'+k))}catch(e){return null}},
 set:function(k,v){try{localStorage.setItem('wx.'+k,JSON.stringify(v))}catch(e){}}};
var place=null, wx=null, wxAt=0, wxFail=false, alerts=[], alertState='none', cityTemps=[], epoch=0;
var metric=false, zoom=8;

function el(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n}
function getJSON(url){
 var c=window.AbortController?new AbortController():null, t=setTimeout(function(){if(c)c.abort()},20000);
 return fetch(url,c?{signal:c.signal}:{}).then(function(r){
  if(!r.ok){var e=new Error('HTTP '+r.status);e.status=r.status;throw e}return r.json()})
  .then(function(j){clearTimeout(t);return j},function(e){clearTimeout(t);throw e});
}
function fmt(sec,opt){var o={};for(var k in opt)o[k]=opt[k];if(wx&&wx.timezone)o.timeZone=wx.timezone;
 try{return new Intl.DateTimeFormat('en-US',o).format(new Date(sec*1000))}catch(e){delete o.timeZone;return new Intl.DateTimeFormat('en-US',o).format(new Date(sec*1000))}}
function hm(s){return fmt(s,{hour:'numeric',minute:'2-digit'})}
function deg(v){return v==null?'–':Math.round(v)+'°'}
function speed(v){return Math.round(v)+(metric?' km/h':' mph')}
function compass(d){return['N','NE','E','SE','S','SW','W','NW'][Math.round(d/45)%8]}
function inUS(p){
 if(p.country)return p.country==='US'||p.country==='PR';
 return (p.lat>24&&p.lat<49.5&&p.lon>-125&&p.lon<-66)||(p.lat>51&&p.lon<-129)||(p.lat>18&&p.lat<23&&p.lon<-154)||(p.lat>17.8&&p.lat<18.6&&p.lon>-67.4&&p.lon<-65.1)}
function conus(p){return inUS(p)&&p.lat>24&&p.lat<50&&p.lon>-126&&p.lon<-66}

/* ---------- weather codes and icons ---------- */
function describe(c,day){
 var m={0:day?'Sunny':'Clear',1:day?'Mostly sunny':'Mostly clear',2:'Partly cloudy',3:'Cloudy',45:'Fog',48:'Freezing fog',51:'Light drizzle',53:'Drizzle',55:'Heavy drizzle',56:'Freezing drizzle',57:'Freezing drizzle',61:'Light rain',63:'Rain',65:'Heavy rain',66:'Freezing rain',67:'Heavy freezing rain',71:'Light snow',73:'Snow',75:'Heavy snow',77:'Snow grains',80:'Light showers',81:'Showers',82:'Heavy showers',85:'Snow showers',86:'Heavy snow showers',95:'Thunderstorms',96:'Storms with hail',99:'Storms with heavy hail'};
 return m[c]||'Conditions unavailable'}
function icon(c,day){
 var sun='<circle cx="CX" cy="CY" r="R" fill="#f7b733"/>', cloud='<path d="M17 45a10 10 0 0 1 0-20 14 14 0 0 1 27-3 11.5 11.5 0 0 1 3 23z" fill="FILL"/>';
 function orb(x,y,r,rays){
  if(!day)return '<path d="M'+(x+r*.35)+' '+(y-r)+'a'+r+' '+r+' 0 1 0 '+(r*.75)+' '+(r*1.35)+'a'+(r*.85)+' '+(r*.85)+' 0 0 1 '+(-r*.75)+' '+(-r*1.35)+'z" fill="#f3e3b0"/>';
  var s=sun.replace('CX',x).replace('CY',y).replace('R',r);
  if(rays)for(var i=0;i<8;i++){var a=i*Math.PI/4,q=Math.cos(a),w=Math.sin(a);s+='<path d="M'+(x+q*(r+5))+' '+(y+w*(r+5))+'L'+(x+q*(r+11))+' '+(y+w*(r+11))+'" stroke="#f7b733" stroke-width="4" stroke-linecap="round"/>'}
  return s}
 function drops(col,n){var s='';for(var i=0;i<n;i++)s+='<path d="M'+(20+i*11)+' 49l-4 9" stroke="'+col+'" stroke-width="3.6" stroke-linecap="round"/>';return s}
 function flakes(){return [18,31,44].map(function(x,i){return '<circle cx="'+x+'" cy="'+(i%2?58:52)+'" r="3" fill="#fff"/>'}).join('')}
 var pale=cloud.replace('FILL','#d5dfe4'),dark=cloud.replace('FILL','#8fa3ae'),b;
 if(c<=1)b=orb(32,32,14,true);
 else if(c===2)b=orb(43,20,12,false)+pale;
 else if(c===3)b='<g transform="translate(9 -7) scale(.9)">'+dark+'</g>'+pale;
 else if(c===45||c===48)b='<g stroke="#d5dfe4" stroke-width="5" stroke-linecap="round"><path d="M12 20h36M18 32h36M10 44h38"/></g>';
 else if((c>=71&&c<=77)||c===85||c===86)b=pale+flakes();
 else if(c>=95)b=dark+'<path d="M33 40l-9 13h7l-3 11 12-15h-7l4-9z" fill="#f7b733"/>';
 else if(c===56||c===57||c===66||c===67)b=pale+drops('#8fcfe2',2)+'<circle cx="43" cy="54" r="3" fill="#fff"/>';
 else b=((c===65||c===82)?dark:pale)+drops('#8fcfe2',c<60||c===61||c===80?2:3);
 return '<svg class="wx" viewBox="0 0 64 64" aria-hidden="true">'+b+'</svg>'}

/* ---------- map ---------- */
var map=L.map('map',{zoomControl:false,attributionControl:false,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,touchZoom:false,zoomAnimation:false,fadeAnimation:false});
[['radar',250],['lines',300],['names',350]].forEach(function(p){map.createPane(p[0]).style.zIndex=p[1]});
/* The background map is drawn from data inside this file, so it needs no map service. */
map.createPane('land').style.zIndex=200;
var landCanvas=L.canvas({pane:'land'}),lineCanvas=L.canvas({pane:'lines'});
function shape(g,pane,style){style.interactive=false;return L.geoJSON(g,{pane:pane,interactive:false,renderer:pane==='land'?landCanvas:lineCanvas,style:style})}
shape(MAP.worldLand,'land',{fillColor:'#1b2c37',fillOpacity:1,color:'#4d6675',weight:1}).addTo(map);
shape(MAP.usLand,'land',{fillColor:'#1b2c37',fillOpacity:1,color:'#6f8896',weight:1.5}).addTo(map);
var counties=shape(MAP.counties,'land',{color:'#31454f',weight:1});
shape(MAP.borders,'lines',{color:'#8ba3b0',weight:1.5,opacity:.75}).addTo(map);
shape(MAP.states,'lines',{color:'#9fb4bf',weight:1.8,opacity:.8}).addTo(map);
var cityLayer=L.layerGroup().addTo(map), shownCities=[];

/* The radar centre is the open area right of the panel, not the middle of the screen. */
function openArea(){
 var s=map.getSize(),p=document.querySelector('.panel').getBoundingClientRect(),h=document.querySelector('.place').getBoundingClientRect(),t=$('strip').getBoundingClientRect();
 if(p.width>s.x*.8)return{x:s.x/2,y:(h.bottom+Math.max(p.top,h.bottom+60))/2,left:0,top:h.bottom,bottom:p.top};
 return{x:(p.right+s.x)/2,y:t.top/2,left:p.right,top:0,bottom:t.top}}
function aim(){
 if(!place)return;
 map.invalidateSize({animate:false,pan:false});
 var s=map.getSize(),a=openArea(),pt=map.project([place.lat,place.lon],zoom);
 map.setView(map.unproject(pt.add([s.x/2-a.x,s.y/2-a.y]),zoom),zoom,{animate:false});
 if(zoom>=7&&place.lon<-60&&place.lat>17)counties.addTo(map);else map.removeLayer(counties);
 pickCities();drawCities()}
function pickCities(){
 var a=openArea(),s=map.getSize(),rem=parseFloat(getComputedStyle(document.documentElement).fontSize);
 var r=document.querySelector('.radar').getBoundingClientRect(),home=map.latLngToContainerPoint([place.lat,place.lon]);
 var used=[{x:home.x,y:home.y}];shownCities=[];
 for(var i=0;i<CITIES.length&&shownCities.length<14;i++){
  var c=CITIES[i],p=map.latLngToContainerPoint([c[1],c[2]]),m=6*rem;
  if(p.x<a.left+m||p.x>s.x-m||p.y<a.top+4*rem||p.y>a.bottom-3*rem)continue;
  if(p.x>r.left-m&&p.x<r.right+m&&p.y>r.top-3*rem&&p.y<r.bottom+3*rem)continue;
  if(used.some(function(u){return Math.abs(u.x-p.x)<13*rem&&Math.abs(u.y-p.y)<8*rem}))continue;
  used.push(p);shownCities.push({name:c[0],lat:c[1],lon:c[2],t:null})}}
function drawCities(){
 cityLayer.clearLayers();
 L.marker([place.lat,place.lon],{pane:'names',interactive:false,keyboard:false,icon:L.divIcon({className:'',iconSize:[0,0],html:'<div class="home"><i></i></div>'})}).addTo(cityLayer);
 shownCities.forEach(function(c){
  var d=el('div','city');if(c.t!=null)d.appendChild(el('b','',deg(c.t)));d.appendChild(el('span','',c.name));
  L.marker([c.lat,c.lon],{pane:'names',interactive:false,keyboard:false,icon:L.divIcon({className:'',iconSize:[0,0],html:d})}).addTo(cityLayer)})}

/* ---------- radar loop ---------- */
var frames=[],past=[],future=[],frame=0,hold=0,radarAt=0,futureAt=0,jobs={past:0,future:0};
var IEM='https://mesonet.agron.iastate.edu';
function stamp(sec){return new Date(sec*1000).toISOString().replace(/\D/g,'').slice(0,12)}
function radarSource(){
 if(conus(place)){
  /* Ask for each scan by its exact time: the times shown are true, and old scans never download twice. */
  return getJSON(IEM+'/data/gis/images/4326/USCOMP/n0q_0.json?t='+Math.floor(Date.now()/MIN)).then(function(j){return Date.parse(j.meta.valid)/1000}).catch(function(){return NaN}).then(function(t){
   if(!t)t=Math.floor(Date.now()/(5*MIN))*300-300;
   var list=[];for(var m=45;m>=0;m-=5)list.push({time:t-m*60,url:IEM+'/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-'+stamp(t-m*60)+'/{z}/{x}/{y}.png'});
   return{list:list,native:10,credit:'Radar: NOAA/NWS NEXRAD via Iowa Environmental Mesonet',scale:'#04e9e7,#019ff4,#0300f4,#02fd02,#01c501,#008e00,#fdf802,#e5bc00,#fd9500,#fd0000,#bc0000,#f800fd'}})}
 return getJSON('https://api.rainviewer.com/public/weather-maps.json').then(function(j){
  /* RainViewer allows 100 requests a minute and stops at zoom 7, so: few frames, large tiles. */
  return{list:j.radar.past.slice(-4).map(function(f){return{time:f.time,url:j.host+f.path+'/512/{z}/{x}/{y}/2/1_1.png'}}),native:8,big:true,credit:'Radar: RainViewer',scale:'#88ddee,#0099cc,#005588,#ffee00,#ffaa00,#ff4400,#c10000,#ffaaff'}})}
/* NOAA's HRRR storm model: hourly out to 18 hours from the newest run, then every 3 hours to 48 from the last long run. */
function futureSource(){
 if(!conus(place))return Promise.resolve([]);
 var run=function(f){return getJSON(IEM+'/data/gis/images/4326/hrrr/refd_'+f+'.json?t='+Math.floor(Date.now()/MIN)).then(function(j){return Date.parse(j.model_init_utc)/1000}).catch(function(){return NaN})};
 return Promise.all([run('1080'),run('2880')]).then(function(init){
  var out=[],now=Date.now()/1000,last=now;
  var add=function(start,h){var m=('000'+h*60).slice(-4);last=start+h*3600;out.push({time:last,url:IEM+'/cache/tile.py/1.0.0/hrrr::REFD-F'+m+'-'+stamp(start)+'/{z}/{x}/{y}.png'})};
  if(init[0])for(var h=1;h<=18;h++)if(init[0]+h*3600>now)add(init[0],h);
  if(init[1])for(var k=1;k<=48;k++)if(init[1]+k*3600>=last+3*3600||(k===48&&init[1]+k*3600>last))add(init[1],k);
  if(!out.length)throw new Error('no model run');
  return out})}
/* Loads one set of frames out of sight, then swaps it in. Frames already on the map are kept. */
function loadSet(kind,list,opt,done){
 var job=++jobs[kind],old=kind==='past'?past:future,waiting=list.length,over=false,timer;
 var next=list.map(function(f){
  var kept=old.filter(function(o){return o.url===f.url})[0];if(kept){waiting--;return kept}
  var good=0,bad=0,ended=false;
  var layer=L.tileLayer(f.url,{tileSize:opt.big?512:256,zoomOffset:opt.big?-1:0,pane:'radar',opacity:0,maxNativeZoom:opt.native,maxZoom:12,keepBuffer:0,updateWhenZooming:false});
  layer.on('tileload',function(){good++}).on('tileerror',function(){bad++});
  layer.once('load',function(){if(!ended){ended=true;if(--waiting===0)setTimeout(finish,0)}});
  return{url:f.url,layer:layer,time:f.time,future:kind==='future',ok:function(){return good>0||bad===0}}});
 next.forEach(function(n){if(!map.hasLayer(n.layer))n.layer.addTo(map)});
 timer=setTimeout(finish,45000);if(!waiting)setTimeout(finish,0);
 function finish(){
  if(over)return;over=true;clearTimeout(timer);
  var live=job===jobs[kind],inUse=kind==='past'?past:future;
  var usable=live?next.filter(function(n){return !n.layer.isLoading()&&n.ok()}):[];
  next.forEach(function(n){if(usable.indexOf(n)<0&&(live||inUse.indexOf(n)<0))map.removeLayer(n.layer)});
  if(!live)return;
  if(!usable.length)return done(false);
  inUse.forEach(function(o){if(usable.indexOf(o)<0)map.removeLayer(o.layer)});
  if(kind==='past')past=usable;else future=usable;
  joinFrames();done(true)}}
function joinFrames(){
 var showing=frames[frame],start=frames.length===0||!past.length;
 var newest=past.length?past[past.length-1].time:0;
 frames=past.concat(future.filter(function(f){return f.time>Math.max(newest,Date.now()/1000)}));
 future.forEach(function(f){if(frames.indexOf(f)<0)f.layer.setOpacity(0)});
 var i=frames.indexOf(showing);frame=i>=0?i:Math.max(0,past.length-1);if(start)hold=0;
 $('ticks').innerHTML='';frames.forEach(function(){$('ticks').appendChild(el('i'))});
 if(frames.length)showFrame()}
function loadRadar(){
 var e=epoch,z=zoom;radarAt=Date.now();
 return radarSource().then(function(src){
  if(e!==epoch||z!==zoom)return;
  if(!src.list.length)throw new Error('no frames');
  loadSet('past',src.list,src,function(ok){
   if(!ok)return radarFailed();
   $('scale').style.background='linear-gradient(90deg,'+src.scale+')';radarCredit=src.credit;credits();
   if(!futureAt)loadFuture()})
 }).catch(function(){if(e===epoch&&z===zoom){radarFailed();if(!futureAt)loadFuture()}})}
function loadFuture(){
 var e=epoch,z=zoom,again=function(){futureAt=Date.now()-FUTURE_MS+MIN};futureAt=Date.now();
 futureSource().then(function(list){if(e!==epoch||z!==zoom||!list.length)return;
  /* The model grid is about 3 km, so coarser tiles lose nothing and spare the TV's memory. */
  loadSet('future',list,{native:6},function(ok){if(!ok)again();else credits()})}).catch(function(){if(e===epoch)again()})}
var radarCredit='';
function credits(){$('credit').textContent=[radarCredit,future.length?'Future radar: NOAA HRRR':'','Forecast: '+(wx&&wx.source||'Open-Meteo'),inUS(place)?'Alerts: NWS':'','Map: US Census, Natural Earth, GeoNames'].filter(Boolean).join('  ·  ')}
function radarFailed(){
 radarAt=Date.now()-RADAR_MS+MIN; /* try again in a minute */
 if(!frames.length){$('rlabel').textContent='Radar unavailable, retrying';$('rtime').textContent=''}}
function clearRadar(){jobs.past++;jobs.future++;past.concat(future).forEach(function(f){map.removeLayer(f.layer)});frames=[];past=[];future=[];futureAt=0;$('ticks').innerHTML='';$('rtime').textContent='';$('rlabel').textContent='Loading radar'}
function showFrame(){
 var f=frames[frame],now=Date.now()/1000,newest=past.length?past[past.length-1].time:0;
 frames.forEach(function(x,i){x.layer.setOpacity(i===frame?(x.future?.68:.78):0);$('ticks').children[i].className=(x.future?'f':'')+(i<=frame?' on':'')});
 document.querySelector('.radar').className='radar'+(f.future?' ahead':'');
 $('rlabel').textContent=f.future?'Future radar, +'+Math.max(1,Math.round((f.time-now)/3600))+' hr':now-newest>25*60?'Radar delayed':f===past[past.length-1]?'Latest radar':'Past radar';
 $('rtime').textContent=(isToday(f.time)?'':fmt(f.time,{weekday:'short'})+' ')+hm(f.time)}
setInterval(function(){
 if(!frames.length)return;
 var f=frames[frame],wait=frame===frames.length-1||(past.length&&f===past[past.length-1])?5:f.future?2:1;
 if(++hold<wait)return;
 hold=0;frame=(frame+1)%frames.length;showFrame()},500);

/* ---------- weather and alerts ---------- */
function units(){return metric?'&temperature_unit=celsius&wind_speed_unit=kmh':'&temperature_unit=fahrenheit&wind_speed_unit=mph'}
var weatherTry=0;
function nwsPoint(){return (+(+place.lat).toFixed(4))+','+(+(+place.lon).toFixed(4))}
function nwsCode(t){t=t.toLowerCase();
 return /thunder/.test(t)?95:/freezing|sleet|ice/.test(t)?66:/snow|flurr|blizzard/.test(t)?(/shower/.test(t)?85:/heavy|blizzard/.test(t)?75:/light|flurr/.test(t)?71:73):/drizzle/.test(t)?51:/shower/.test(t)?80:/rain/.test(t)?(/heavy/.test(t)?65:/light/.test(t)?61:63):/fog|haze|smoke/.test(t)?45:/partly|mostly sunny|mostly clear/.test(t)?2:/cloud|overcast/.test(t)?3:/sunny|clear|fair/.test(t)?0:3}
/* Backup forecast for US locations, reshaped to match Open-Meteo. */
function nwsWeather(){
 var C=function(f){return metric?(f-32)*5/9:f},W=function(t){var n=(t||'').match(/\d+/g);return n?n[n.length-1]*(metric?1.609:1):0};
 return getJSON('https://api.weather.gov/points/'+nwsPoint()).then(function(p){
  return Promise.all([getJSON(p.properties.forecastHourly),getJSON(p.properties.forecast)]).then(function(a){
   var now=Date.now()/1000,h=a[0].properties.periods.filter(function(x){return Date.parse(x.endTime)/1000>now}),c=h[0],byDay={},order=[];
   var pop=function(x){return x.probabilityOfPrecipitation&&x.probabilityOfPrecipitation.value||0};
   a[1].properties.periods.forEach(function(x){var k=x.startTime.slice(0,10);
    if(!x.isDaytime&&+x.startTime.slice(11,13)<6)k=new Date(Date.parse(k)-864e5).toISOString().slice(0,10);
    if(!byDay[k]){byDay[k]={t:Date.parse(k+'T00:00:00'+x.startTime.slice(19))/1000,rain:0};order.push(k)}
    var d=byDay[k];d.rain=Math.max(d.rain,pop(x));if(x.isDaytime){d.hi=x.temperature;d.code=nwsCode(x.shortForecast)}else{d.lo=x.temperature;if(d.code==null)d.code=nwsCode(x.shortForecast)}});
   var hourly=function(k){return h.filter(function(x){return x.startTime.slice(0,10)===k}).map(function(x){return x.temperature})};
   var ds=order.map(function(k){var d=byDay[k],t=hourly(k);if(d.hi==null&&t.length)d.hi=Math.max.apply(null,t);if(d.lo==null&&t.length)d.lo=Math.min.apply(null,t);return d}).filter(function(d){return d.hi!=null&&d.lo!=null}).slice(0,7);
   var pick=function(k){return ds.map(function(d){return d[k]})};
   return{source:'NWS',timezone:p.properties.timeZone,
    current:{temperature_2m:C(c.temperature),relative_humidity_2m:c.relativeHumidity&&c.relativeHumidity.value,is_day:+c.isDaytime,weather_code:nwsCode(c.shortForecast),wind_speed_10m:W(c.windSpeed),wind_direction_10m:Math.max(0,['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'].indexOf(c.windDirection))*22.5,dew_point_2m:c.dewpoint&&c.dewpoint.value!=null?C(c.dewpoint.value*9/5+32):null},
    hourly:{time:h.map(function(x){return Date.parse(x.startTime)/1000}),temperature_2m:h.map(function(x){return C(x.temperature)}),precipitation_probability:h.map(pop),weather_code:h.map(function(x){return nwsCode(x.shortForecast)}),is_day:h.map(function(x){return +x.isDaytime})},
    daily:{time:pick('t'),weather_code:pick('code'),temperature_2m_max:ds.map(function(d){return C(d.hi)}),temperature_2m_min:ds.map(function(d){return C(d.lo)}),precipitation_probability_max:pick('rain'),sunrise:[],sunset:[]}}})})}
function loadWeather(){
 var e=epoch;weatherTry=Date.now();
 var url='https://api.open-meteo.com/v1/forecast?latitude='+place.lat+'&longitude='+place.lon+
 '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m'+
 '&hourly=temperature_2m,precipitation_probability,weather_code,is_day'+
 '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,rain_sum,showers_sum,snowfall_sum,wind_gusts_10m_max'+units()+'&precipitation_unit='+(metric?'mm':'inch')+'&timezone=auto&forecast_days=16&timeformat=unixtime';
 getJSON(url).catch(function(x){if(e===epoch&&inUS(place))return nwsWeather();throw x}).then(function(j){if(e!==epoch)return;var first=!wx;wx=j;credits();wxAt=Date.now();wxFail=false;tick();drawStrip();if(first){segIndex=liveAlerts().some(urgent)?0:1;renderSegment()}refreshTicker(first)})
 .catch(function(){if(e!==epoch)return;wxFail=true;weatherTry=Date.now()-WEATHER_MS+30000;drawStrip();if(!wx)renderSegment();refreshTicker(false)})}
/* Written forecast from National Weather Service forecasters, US only. */
var texts=[],textTry=0,cityTry=0;
function loadText(){
 textTry=Date.now();if(!inUS(place))return;var e=epoch;
 getJSON('https://api.weather.gov/points/'+nwsPoint()).then(function(p){return getJSON(p.properties.forecast)}).then(function(j){
  if(e!==epoch)return;texts=j.properties.periods.map(function(p){return{name:p.name,text:p.detailedForecast,end:Date.parse(p.endTime)}});refreshTicker(false)})
 .catch(function(){if(e===epoch)textTry=Date.now()-TEXT_MS+MIN})}
function liveTexts(){return texts.filter(function(t){return t.end>Date.now()})}
function loadCityTemps(){
 cityTry=Date.now();
 var e=epoch,list=shownCities;if(!list.length)return;
 getJSON('https://api.open-meteo.com/v1/forecast?latitude='+list.map(function(c){return c.lat}).join(',')+'&longitude='+list.map(function(c){return c.lon}).join(',')+'&current=temperature_2m,weather_code,is_day'+units())
 .then(function(j){if(e!==epoch||list!==shownCities)return;[].concat(j).forEach(function(r,i){if(list[i]&&r.current){list[i].t=r.current.temperature_2m;list[i].code=r.current.weather_code;list[i].day=r.current.is_day}});drawCities();refreshTicker(false)}).catch(function(){})}
var RANK={Extreme:0,Severe:1,Moderate:2,Minor:3,Unknown:4},alertTry=0;
function urgent(a){return /Warning$/.test(a.event)&&(a.severity==='Extreme'||a.severity==='Severe')}
function loadAlerts(){
 alertTry=Date.now();
 if(!inUS(place)){alerts=[];alertState='none';return}
 var e=epoch;
 getJSON('https://api.weather.gov/alerts/active?point='+nwsPoint()).then(function(j){
  if(e!==epoch)return;
  var seen={},before=alerts.map(function(a){return a.id}),had=alertState;
  alerts=j.features.map(function(f){return f.properties}).filter(function(a){return a.status==='Actual'&&a.messageType!=='Cancel'})
   .sort(function(a,b){return (urgent(b)-urgent(a))||(RANK[a.severity]-RANK[b.severity])})
   .filter(function(a){if(seen[a.event])return false;return seen[a.event]=true});
  alertState='ok';
  var fresh=alerts.some(function(a){return before.indexOf(a.id)<0});
  if(fresh||before.length!==alerts.length||had!=='ok')refreshTicker(fresh);
  if(fresh&&urgent(alerts[0])){segIndex=0;renderSegment()}
 }).catch(function(){if(e!==epoch)return;alertTry=Date.now()-ALERT_MS+15000;if(alertState!=='failed'){alertState='failed';refreshTicker(false)}})}
function liveAlerts(){var n=Date.now();return alerts.filter(function(a){return !(Date.parse(a.ends||a.expires)<n)})}
function until(a){var t=Date.parse(a.ends||a.expires)/1000;if(!t)return'';
 return 'Until '+(fmt(t,{day:'numeric'})===fmt(Date.now()/1000,{day:'numeric'})?'':fmt(t,{weekday:'long'})+' ')+hm(t)}

/* ---------- panel segments ---------- */
function futureHours(){var now=Date.now()/1000-3599,h=wx.hourly;return h.time.map(function(t,i){return{t:t,temp:h.temperature_2m[i],rain:h.precipitation_probability[i],code:h.weather_code[i],day:h.is_day[i]}}).filter(function(x){return x.t>now})}
function days(){var d=wx.daily,now=Date.now()/1000;return d.time.map(function(t,i){return{t:t,code:d.weather_code[i],hi:d.temperature_2m_max[i],lo:d.temperature_2m_min[i],rain:d.precipitation_probability_max[i],rise:d.sunrise[i],set:d.sunset[i],wet:d.rain_sum?d.rain_sum[i]+d.showers_sum[i]:null,snow:d.snowfall_sum?d.snowfall_sum[i]/(!metric&&wx.daily_units&&wx.daily_units.snowfall_sum==='cm'?2.54:1):null,gust:d.wind_gusts_10m_max?d.wind_gusts_10m_max[i]:null}}).filter(function(x){return x.t+86400>now&&x.hi!=null&&x.lo!=null})}
function pct(v){return v==null?'–':Math.round(v)+'%'}
function isToday(t){return fmt(t,{day:'numeric'})===fmt(Date.now()/1000,{day:'numeric'})}
var segments=[
 {title:'Weather alerts',when:function(){return liveAlerts().length},draw:function(b){
  var l=liveAlerts();l.slice(0,3).forEach(function(a){
   var n=el('div','alert'+(urgent(a)?' severe':'')+(l.length>1?' brief':''));n.appendChild(el('h3','',a.event));n.appendChild(el('p','u',until(a)));
   n.appendChild(el('p','d',(a.description||a.headline||'').replace(/^\*\s*/,'').replace(/\n\*\s*/g,' ').replace(/\s+/g,' ')));b.appendChild(n)});
  if(l.length>3)b.appendChild(el('p','','Plus '+(l.length-3)+' more, listed below'))}},
 {title:'Right now',draw:function(b){
  var c=wx.current,g=el('div','big');g.innerHTML='<b>'+deg(c.temperature_2m)+'</b>'+icon(c.weather_code,c.is_day);b.appendChild(g);
  b.appendChild(el('div','cond',describe(c.weather_code,c.is_day)));
  var f=el('div','facts');[['Feels like',c.apparent_temperature==null?null:deg(c.apparent_temperature)],['Wind',c.wind_speed_10m<1?'Calm':compass(c.wind_direction_10m)+' '+speed(c.wind_speed_10m)],['Gusts',c.wind_gusts_10m==null?null:speed(c.wind_gusts_10m)],['Humidity',pct(c.relative_humidity_2m)],['Dew point',deg(c.dew_point_2m)],['Pressure',c.pressure_msl==null?null:metric?Math.round(c.pressure_msl)+' hPa':(c.pressure_msl*.02953).toFixed(2)+' in']]
  .filter(function(r){return r[1]!=null}).forEach(function(r){var d=el('div');d.appendChild(el('span','',r[0]));d.appendChild(el('b','',r[1]));f.appendChild(d)});b.appendChild(f)}},
 {title:'Next 8 hours',draw:function(b){
  var w=el('div','hours');futureHours().slice(0,8).forEach(function(h,i){var r=el('div','row');r.innerHTML='<span class="t">'+(i?fmt(h.t,{hour:'numeric'}):'Now')+'</span>'+icon(h.code,h.day)+'<span class="deg">'+deg(h.temp)+'</span><span class="rain">'+pct(h.rain)+' rain</span>';
   if((h.code>=71&&h.code<=77)||h.code===85||h.code===86)r.lastChild.textContent=pct(h.rain)+' snow';w.appendChild(r)});b.appendChild(w)}},
 {title:'The next 2 days',when:function(){return wx&&futureHours().length>24},draw:function(b){
  var h=futureHours(),w=el('div','hours'),part={6:'morning',12:'afternoon',18:'evening',0:'overnight'},rows=[];
  h.forEach(function(x,i){var hr=+fmt(x.t,{hour:'numeric',hourCycle:'h23'})%24;if(part[hr]&&rows.length<8){
   var six=h.slice(i,i+6);rows.push({n:fmt(hr===0?x.t-3600:x.t,{weekday:'short'})+' '+part[hr],mid:six[Math.min(3,six.length-1)],worst:six.reduce(function(a,c){return c.code>a.code?c:a}),rain:Math.max.apply(null,six.map(function(c){return c.rain||0}))})}});
  rows.forEach(function(x){var r=el('div','row part');r.innerHTML='<span class="t">'+x.n+'</span>'+icon(x.worst.code,x.mid.day)+'<span class="deg">'+deg(x.mid.temp)+'</span><span class="rain">'+pct(x.rain)+'</span>';w.appendChild(r)});b.appendChild(w)}},
 {title:'Rain, snow and wind',when:function(){return wx&&days()[0]&&days()[0].gust!=null},draw:function(b){
  var w=el('div','days');days().slice(0,7).forEach(function(x){var r=el('div','row'),a=[];
   if(x.snow>=(metric?.1:.05))a.push(+x.snow.toFixed(1)+(metric?' cm':' in')+' snow');if(x.wet>=(metric?.2:.01))a.push(+x.wet.toFixed(metric?1:2)+(metric?' mm':' in')+' rain');
   r.innerHTML='<span class="t">'+dayName(x.t)+'</span><span class="amt"></span><span class="gust"></span>';r.children[1].textContent=a.join(', ')||'Dry';r.children[2].textContent='Gusts '+Math.round(x.gust);w.appendChild(r)});b.appendChild(w)}},
 {title:'Forecast in detail',stay:26000,when:function(){return liveTexts().length},draw:function(b){
  liveTexts().slice(0,2).forEach(function(t){var n=el('div','words');n.appendChild(el('h3','',t.name));n.appendChild(el('p','',t.text));b.appendChild(n)})}}
];
var segIndex=1,segAt=0;
function active(){return segments.filter(function(s){return !s.when||s.when()})}
function dayName(t){return isToday(t)?'Today':fmt(t+43200,{weekday:'short'})}
/* The long-range forecast stays on screen all the time. */
function drawStrip(){
 var b=$('days');b.innerHTML='';
 if(!wx){$('stitle').textContent='Forecast';$('supd').textContent=wxFail?'Not available, retrying':'Loading';$('snote').textContent='';return}
 var d=days();$('stitle').textContent=d.length+'-day forecast';
 $('supd').textContent='Updated '+hm(wxAt/1000);$('snote').textContent=d.length>7?'Shaded days are less certain':'';
 d.forEach(function(x,i){var c=el('div','day'+(i>=7?' far':''));
  c.innerHTML='<span class="n">'+dayName(x.t)+(i>=6?' '+fmt(x.t+43200,{day:'numeric'}):'')+'</span>'+icon(x.code,1)+'<span class="r"><b>'+deg(x.hi)+'</b> '+deg(x.lo)+'</span><span class="p">'+pct(x.rain)+'</span>';b.appendChild(c)})}
function renderSegment(step){
 segAt=Date.now();var b=$('seg');
 var list=active(),i=list.indexOf(segments[segIndex]);
 if(step)i=(i<0?0:i+step+list.length)%list.length;if(i<0)i=0;
 segIndex=segments.indexOf(list[i]);
 b.innerHTML='';b.classList.remove('enter');void b.offsetWidth;b.classList.add('enter');
 b.appendChild(el('h2','',segments[segIndex].title));
 if(!wx&&segIndex!==0){b.appendChild(el('p','',wxFail?'The forecast service is not answering. Trying again every 30 seconds.':'Getting the latest conditions'))}
 else segments[segIndex].draw(b);
 $('pips').innerHTML='';list.forEach(function(s){$('pips').appendChild(el('i',s===segments[segIndex]?'on':''))})}

/* ---------- ticker ---------- */
var tx=0,tw=0,tickerDirty=false,lastT=0;
function tickerItems(){
 var out=[],l=liveAlerts();
 l.forEach(function(a){out.push(a.event+(until(a)?', '+until(a).charAt(0).toLowerCase()+until(a).slice(1):'')+(a.areaDesc?' for '+a.areaDesc.split(';').slice(0,4).join(','):''))});
 if(alertState==='failed')out.push('Weather alerts are not updating. Check another source for warnings');
 if(wx){
  if(Date.now()-wxAt>30*MIN)out.push('Conditions last updated at '+hm(wxAt/1000));
  var c=wx.current,d=days(),h=futureHours();
  out.push(place.name+': '+deg(c.temperature_2m)+' and '+describe(c.weather_code,c.is_day).toLowerCase()+(c.apparent_temperature==null?'':', feels like '+deg(c.apparent_temperature)));
  if(d[0])out.push('Today: '+describe(d[0].code,1).toLowerCase()+', high '+deg(d[0].hi)+', low '+deg(d[0].lo));
  var wet=h.slice(0,24).filter(function(x){return x.rain>=50})[0];
  out.push(wet?'Best chance of precipitation starts around '+fmt(wet.t,{hour:'numeric'})+' ('+pct(wet.rain)+')':'Precipitation chance peaks at '+pct(Math.max.apply(null,h.slice(0,24).map(function(x){return x.rain||0})))+' over the next 24 hours');
  if(d[1])out.push('Tomorrow: '+describe(d[1].code,1).toLowerCase()+', high '+deg(d[1].hi)+', low '+deg(d[1].lo));
  liveTexts().slice(0,4).forEach(function(t){out.push(t.name+': '+t.text)});
  if(d.length>7){var a=d.slice(1),hot=a.reduce(function(p,x){return x.hi>p.hi?x:p}),cold=a.reduce(function(p,x){return x.lo<p.lo?x:p});
   out.push('Looking ahead: warmest '+longDay(hot.t)+' at '+deg(hot.hi)+', coldest '+longDay(cold.t)+' at '+deg(cold.lo))}
  var n=Date.now()/1000,s=[];d.slice(0,2).forEach(function(x){s.push(['Sunrise',x.rise],['Sunset',x.set])});s=s.filter(function(x){return x[1]>n})[0];
  if(s)out.push(s[0]+' at '+hm(s[1]))}
 shownCities.forEach(function(c){if(c.t!=null&&c.name!==place.name)out.push(c.name+' '+deg(c.t)+', '+describe(c.code,c.day).toLowerCase())});
 if(!out.length)out.push(wxFail?'Waiting for the weather service to answer':'Getting the latest weather');
 return out}
function longDay(t){return fmt(t+43200,{weekday:'long',month:'short',day:'numeric'})}
function buildTicker(){
 tickerDirty=false;var r=$('run');r.innerHTML='';tickerItems().forEach(function(t){r.appendChild(el('span','',t))});
 var l=liveAlerts(),u=l.some(urgent);$('ticker').className='ticker'+(u?' severe':'');$('tag').textContent=u?'Warning':l.length?'Alert':'Now';
 tw=r.offsetWidth;tx=r.parentNode.offsetWidth}
function refreshTicker(now){if(now||tw<$('run').parentNode.offsetWidth)buildTicker();else tickerDirty=true}
function scroll(t){
 var dt=Math.min(100,t-lastT);lastT=t;tx-=dt/1000*TICKER_REM_PER_SEC*parseFloat(rootRem);
 if(tx<-tw)buildTicker();
 $('run').style.transform='translate3d('+tx.toFixed(1)+'px,0,0)';requestAnimationFrame(scroll)}
var rootRem=16;

/* ---------- clock and schedule ---------- */
var started=Date.now(),lastAlertCount=0;
function tick(){
 var n=Date.now();$('clock').textContent=hm(n/1000);$('date').textContent=fmt(n/1000,{weekday:'long',month:'short',day:'numeric'});
 if(!place)return;
 var c=liveAlerts().length;if(c!==lastAlertCount){lastAlertCount=c;refreshTicker(!liveAlerts().some(urgent)&&$('ticker').classList.contains('severe'))}
 if(n-segAt>(segments[segIndex].stay||SEGMENT_MS)&&$('setup').hidden)renderSegment(1);
 if(n-weatherTry>WEATHER_MS)loadWeather();
 if(n-cityTry>CITY_MS)loadCityTemps();
 if(n-textTry>TEXT_MS)loadText();
 if(n-alertTry>ALERT_MS)loadAlerts();
 if(futureAt&&n-futureAt>FUTURE_MS)loadFuture();
 if(n-radarAt>RADAR_MS)loadRadar();
 /* A daily fresh start keeps TV browsers from slowing down, but only while online. */
 if(n-started>24*60*MIN&&!wxFail&&n-wxAt<WEATHER_MS+MIN&&$('setup').hidden)location.reload()}

function go(p,remember){
 place=p;epoch++;wx=null;wxAt=0;wxFail=false;alerts=[];alertState='none';texts=[];lastAlertCount=0;segIndex=1;
 if(remember)store.set('place',p);
 var u=params.get('units')||store.get('units');metric=u?u==='metric':!inUS(p);
 $('name').textContent=p.name;$('setup').hidden=true;
 clearRadar();aim();renderSegment();drawStrip();buildTicker();loadWeather();loadCityTemps();loadText();loadAlerts();loadRadar();tick()}

/* ---------- setup ---------- */
function openSetup(){$('unit').textContent=metric?'Switch to °F':'Switch to °C';$('close').hidden=!place;$('unit').hidden=!place;$('setup').hidden=false;$('q').focus()}
function search(q){return getJSON('https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name='+encodeURIComponent(q.split(',')[0].trim())).then(function(j){
 var hint=(q.split(',')[1]||'').trim().toLowerCase(),r=j.results||[];
 var AB={al:'alabama',ak:'alaska',az:'arizona',ar:'arkansas',ca:'california',co:'colorado',ct:'connecticut',de:'delaware',fl:'florida',ga:'georgia',hi:'hawaii',id:'idaho',il:'illinois',in:'indiana',ia:'iowa',ks:'kansas',ky:'kentucky',la:'louisiana',me:'maine',md:'maryland',ma:'massachusetts',mi:'michigan',mn:'minnesota',ms:'mississippi',mo:'missouri',mt:'montana',ne:'nebraska',nv:'nevada',nh:'new hampshire',nj:'new jersey',nm:'new mexico',ny:'new york',nc:'north carolina',nd:'north dakota',oh:'ohio',ok:'oklahoma',or:'oregon',pa:'pennsylvania',ri:'rhode island',sc:'south carolina',sd:'south dakota',tn:'tennessee',tx:'texas',ut:'utah',vt:'vermont',va:'virginia',wa:'washington',wv:'west virginia',wi:'wisconsin',wy:'wyoming',dc:'district of columbia'};
 hint=AB[hint]||hint;
 if(hint)r=r.filter(function(x){return [x.admin1,x.country,x.country_code].some(function(v){return v&&v.toLowerCase().indexOf(hint)===0})});
 return r.map(function(x){return{name:x.name,lat:x.latitude,lon:x.longitude,country:x.country_code,label:[x.name,x.admin1,x.country].filter(Boolean).join(', ')}})})}
$('form').addEventListener('submit',function(e){
 e.preventDefault();var q=$('q').value.trim();if(!q)return;$('results').innerHTML='';$('msg').textContent='Searching';
 search(q).then(function(r){
  $('msg').textContent=r.length?'Pick your location':'No match for “'+q+'”. Try the city name on its own.';
  r.forEach(function(p){var b=el('button','',p.label);b.type='button';b.onclick=function(){go(p,true)};$('results').appendChild(b)});
  if(r.length)$('results').firstChild.focus()
 }).catch(function(){$('msg').textContent='Search is not answering. Check the internet connection and try again.'})});
$('geo').onclick=function(){
 $('msg').textContent='Finding this device';
 navigator.geolocation.getCurrentPosition(function(g){
  var la=+g.coords.latitude.toFixed(3),lo=+g.coords.longitude.toFixed(3),best=null,bd=1e9;
  CITIES.forEach(function(c){var d=Math.pow(c[1]-la,2)+Math.pow((c[2]-lo)*Math.cos(la*Math.PI/180),2);if(d<bd){bd=d;best=c}});
  go({name:bd<.12?best[0]:'Your area',lat:la,lon:lo},true)
 },function(){$('msg').textContent='This browser would not share its location. Enter a city or ZIP code instead.'},{timeout:15000})};
if(!navigator.geolocation||!window.isSecureContext)$('geo').hidden=true;
$('unit').onclick=function(){store.set('units',metric?'imperial':'metric');params.delete('units');go(place,false)};
$('close').onclick=function(){$('setup').hidden=true};
$('open').onclick=openSetup;
$('full').onclick=function(){var d=document,e=d.documentElement;if(d.fullscreenElement)d.exitFullscreen();else if(e.requestFullscreen)e.requestFullscreen();else if(e.webkitRequestFullscreen)e.webkitRequestFullscreen()};
function setZoom(z){z=Math.max(5,Math.min(10,z));if(z===zoom||!place)return;zoom=z;store.set('zoom',z);clearRadar();aim();loadRadar();loadCityTemps()}
$('zin').onclick=function(){setZoom(zoom+1)};$('zout').onclick=function(){setZoom(zoom-1)};

document.addEventListener('keydown',function(e){
 wake();var k=e.key;
 if(!$('setup').hidden){
  if(k==='Escape'&&place)$('setup').hidden=true;
  if(k==='ArrowDown'||k==='ArrowUp'){var f=[].filter.call($('setup').querySelectorAll('input,button'),function(n){return n.offsetParent}),i=f.indexOf(document.activeElement);f[(i+(k==='ArrowDown'?1:-1)+f.length)%f.length].focus();e.preventDefault()}
  return}
 if(k==='ArrowRight')renderSegment(1);else if(k==='ArrowLeft')renderSegment(-1);
 else if(k==='ArrowUp')setZoom(zoom+1);else if(k==='ArrowDown')setZoom(zoom-1);
 else if(k==='f'||k==='F')$('full').onclick();
 else if(k==='l'||k==='L'||(k==='Enter'&&document.activeElement===document.body)){openSetup();e.preventDefault()}});
var idle;function wake(){document.body.classList.remove('idle');clearTimeout(idle);idle=setTimeout(function(){document.body.classList.add('idle')},4000)}
['mousemove','touchstart','click'].forEach(function(n){document.addEventListener(n,wake)});
var rs;function sized(){rootRem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16}
window.addEventListener('resize',function(){sized();clearTimeout(rs);rs=setTimeout(function(){if(place){aim();loadCityTemps();buildTicker()}},300)});
function stayAwake(){if(navigator.wakeLock&&document.visibilityState==='visible')navigator.wakeLock.request('screen').catch(function(){})}
document.addEventListener('visibilitychange',stayAwake);document.addEventListener('click',stayAwake);

/* ---------- start ---------- */
sized();wake();stayAwake();
zoom=Math.max(5,Math.min(10,parseInt(params.get('zoom'),10)||store.get('zoom')||(window.innerWidth<900?7:8)));
map.setView([39,-96],5,{animate:false});
var la=parseFloat(params.get('lat')),lo=parseFloat(params.get('lon')),q=params.get('q'),saved=store.get('place');
if(isFinite(la)&&isFinite(lo)&&Math.abs(la)<=85&&Math.abs(lo)<=180)go({name:params.get('name')||'Your area',lat:la,lon:lo},true);
else if(q)search(q).then(function(r){if(r[0])go(r[0]);else{$('q').value=q;openSetup();$('msg').textContent='No match for “'+q+'”.'}},function(){if(saved)go(saved);else{$('q').value=q;openSetup();$('msg').textContent='Search is not answering. Try again in a moment.'}});
else go(saved||DEFAULT_PLACE);
tick();setInterval(tick,1000);requestAnimationFrame(function(t){lastT=t;buildTicker();scroll(t)});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){if(place){aim();loadCityTemps();buildTicker()}});
})();
