/* Written without ?. and ?? so older smart-TV browsers can run it. */
(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
var MIN=60000;
/* Shown until a screen has its own saved location. This file is public: keep it to town level. */
var DEFAULT_PLACE={name:'La Crescent',lat:43.828,lon:-91.304,country:'US'};
var SEGMENT_MS=14000, WEATHER_MS=5*MIN, CITY_MS=15*MIN, TEXT_MS=10*MIN, FUTURE_MS=10*MIN, ALERT_MS=MIN, RADAR_MS=MIN/2, TICKER_REM_PER_SEC=11;
var params=new URLSearchParams(location.search);
var store={get:function(k){try{return JSON.parse(localStorage.getItem('wx.'+k))}catch(e){return null}},
 set:function(k,v){try{localStorage.setItem('wx.'+k,JSON.stringify(v))}catch(e){}}};
/* An update builds the new screen in a frame behind this one (see "seamless updates" below). */
var FRAME=params.get('frame')!==null&&window.parent!==window&&!!window.parent.wxShell,shown=!FRAME,retired=false;
/* On a TV, Google Cast opens this same page with ?cast=1. */
var RECEIVER=params.get('cast')!==null||FRAME&&!!window.parent.wxReceiver;
/* Set here because music, which can start while this file is still loading, asks whether we are casting. */
var CAST_ID='',CAST_NS='urn:x-cast:weather.channel',HOST=FRAME?window.parent:window;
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
 var sun='<circle cx="CX" cy="CY" r="R" fill="#f2ff3d"/>', cloud='<path d="M17 45a10 10 0 0 1 0-20 14 14 0 0 1 27-3 11.5 11.5 0 0 1 3 23z" fill="FILL"/>';
 function orb(x,y,r,rays){
  if(!day)return '<path d="M'+(x+r*.35)+' '+(y-r)+'a'+r+' '+r+' 0 1 0 '+(r*.75)+' '+(r*1.35)+'a'+(r*.85)+' '+(r*.85)+' 0 0 1 '+(-r*.75)+' '+(-r*1.35)+'z" fill="#e6ff9c"/>';
  var s=sun.replace('CX',x).replace('CY',y).replace('R',r);
  if(rays)for(var i=0;i<8;i++){var a=i*Math.PI/4,q=Math.cos(a),w=Math.sin(a);s+='<path d="M'+(x+q*(r+5))+' '+(y+w*(r+5))+'L'+(x+q*(r+11))+' '+(y+w*(r+11))+'" stroke="#f2ff3d" stroke-width="4" stroke-linecap="round"/>'}
  return s}
 function drops(col,n){var s='';for(var i=0;i<n;i++)s+='<path d="M'+(20+i*11)+' 49l-4 9" stroke="'+col+'" stroke-width="3.6" stroke-linecap="round"/>';return s}
 function flakes(){return [18,31,44].map(function(x,i){return '<circle cx="'+x+'" cy="'+(i%2?58:52)+'" r="3" fill="#fff"/>'}).join('')}
 var pale=cloud.replace('FILL','#c6ffdc'),dark=cloud.replace('FILL','#57a97c'),b;
 if(c<=1)b=orb(32,32,14,true);
 else if(c===2)b=orb(43,20,12,false)+pale;
 else if(c===3)b='<g transform="translate(9 -7) scale(.9)">'+dark+'</g>'+pale;
 else if(c===45||c===48)b='<g stroke="#c6ffdc" stroke-width="5" stroke-linecap="round"><path d="M12 20h36M18 32h36M10 44h38"/></g>';
 else if((c>=71&&c<=77)||c===85||c===86)b=pale+flakes();
 else if(c>=95)b=dark+'<path d="M33 40l-9 13h7l-3 11 12-15h-7l4-9z" fill="#f2ff3d"/>';
 else if(c===56||c===57||c===66||c===67)b=pale+drops('#35eaff',2)+'<circle cx="43" cy="54" r="3" fill="#fff"/>';
 else b=((c===65||c===82)?dark:pale)+drops('#35eaff',c<60||c===61||c===80?2:3);
 return '<svg class="wx" viewBox="0 0 64 64" aria-hidden="true">'+b+'</svg>'}

/* ---------- map ---------- */
var map=L.map('map',{zoomControl:false,attributionControl:false,dragging:false,scrollWheelZoom:false,doubleClickZoom:false,boxZoom:false,keyboard:false,touchZoom:false,zoomAnimation:false,fadeAnimation:false});
[['radar',250],['lines',300],['names',350]].forEach(function(p){map.createPane(p[0]).style.zIndex=p[1]});
/* The background map is drawn from data inside this file, so it needs no map service. */
map.createPane('land').style.zIndex=200;
var landCanvas=L.canvas({pane:'land'}),lineCanvas=L.canvas({pane:'lines'});
function shape(g,pane,style){style.interactive=false;return L.geoJSON(g,{pane:pane,interactive:false,renderer:pane==='land'?landCanvas:lineCanvas,style:style})}
shape(MAP.worldLand,'land',{fillColor:'#05160d',fillOpacity:1,color:'#1c6b45',weight:1}).addTo(map);
shape(MAP.usLand,'land',{fillColor:'#05160d',fillOpacity:1,color:'#2bd673',weight:1.5}).addTo(map);
var counties=shape(MAP.counties,'land',{color:'#124a2d',weight:1});
shape(MAP.borders,'lines',{color:'#27b864',weight:1.5,opacity:.75}).addTo(map);
shape(MAP.states,'lines',{color:'#35e07c',weight:1.8,opacity:.8}).addTo(map);
var cityLayer=L.layerGroup().addTo(map), shownCities=[];

/* The radar centre is the open area right of the panel, not the middle of the screen. */
function openArea(){
 var s=map.getSize(),p=document.querySelector('.panel').getBoundingClientRect(),o=$('homebox').getBoundingClientRect(),h=document.querySelector('.place').getBoundingClientRect(),t=$('strip').getBoundingClientRect();
 if(document.body.dataset.quest==='radar')return{x:s.x/2,y:s.y*.48,left:0,right:s.x,top:s.y*.13,bottom:s.y*.84};
 if(p.width>s.x*.8)return{x:s.x/2,y:(h.bottom+Math.max(p.top,h.bottom+60))/2,left:0,right:s.x,top:h.bottom,bottom:p.top};
 if(!o.width)return{x:(p.right+s.x)/2,y:t.top/2,left:p.right,right:s.x,top:0,bottom:t.top};
 return{x:(o.right+p.left)/2,y:t.top/2,left:o.right,right:p.left,top:0,bottom:t.top}}
function aim(){
 if(!place)return;
 map.invalidateSize({animate:false,pan:false});
 var s=map.getSize(),a=openArea(),pt=map.project([place.lat,place.lon],zoom);
 map.setView(map.unproject(pt.add([s.x/2-a.x,s.y/2-a.y]),zoom),zoom,{animate:false});
 if(zoom>=7&&place.lon<-60&&place.lat>17)counties.addTo(map);else map.removeLayer(counties);
 player.resize(a.bottom);pickCities();drawCities();if(countyStates().some(function(s){return tempStates.indexOf(s)<0}))loadCountyTemps()}
function pickCities(){
 var a=openArea(),s=map.getSize(),rem=parseFloat(getComputedStyle(document.documentElement).fontSize);
 var r=document.querySelector('.radar').getBoundingClientRect(),home=map.latLngToContainerPoint([place.lat,place.lon]);
 var key=$('key'),off=key.hidden;key.hidden=!countyOn||!map.hasLayer(counties);var k=key.getBoundingClientRect();key.hidden=off;
 var used=[{x:home.x,y:home.y}];shownCities=[];
 for(var i=0;i<CITIES.length&&shownCities.length<14;i++){
  var c=CITIES[i],p=map.latLngToContainerPoint([c[1],c[2]]),m=6*rem;
  if(p.x<a.left+m||p.x>a.right-m||p.y<a.top+4*rem||p.y>a.bottom-3*rem)continue;
  if(p.x>r.left-m&&p.x<r.right+m&&p.y>r.top-3*rem&&p.y<r.bottom+3*rem)continue;
  if(k.width&&p.x>k.left-m&&p.x<k.right+m&&p.y>k.top-1.5*rem&&p.y<k.bottom+1.5*rem)continue;
  if(used.some(function(u){return Math.abs(u.x-p.x)<13*rem&&Math.abs(u.y-p.y)<8*rem}))continue;
  used.push(p);shownCities.push({name:c[0],lat:c[1],lon:c[2],t:null})}}
function drawCities(){
 cityLayer.clearLayers();drawCounties();
 L.marker([place.lat,place.lon],{pane:'names',interactive:false,keyboard:false,icon:L.divIcon({className:'',iconSize:[0,0],html:'<div class="home"><i></i></div>'})}).addTo(cityLayer);
 shownCities.forEach(function(c){
  var d=el('div','city');var t=liveAt(c.lat,c.lon);if(t==null)t=c.t;if(t!=null&&!countyShown&&(page!=='radar'||questTemps))d.appendChild(el('b','',deg(t)));d.appendChild(el('span','',c.name));
  L.marker([c.lat,c.lon],{pane:'names',interactive:false,keyboard:false,icon:L.divIcon({className:'',iconSize:[0,0],html:d})}).addTo(cityLayer)})}

/* ---------- county temperatures ---------- */
/* Every airport station and highway sensor in the states on screen. Readings arrive 10 to 45 minutes late, so each is
   carried to the present with half of its last hour's trend: on 40 hours of local data that was 10-18% closer to the
   truth than showing the last reading, and closer than using the full trend. */
var countyOn=store.get('counties')!==false,countyShown=0,hist={},temps=[],tempStates=[],tempAt=0,tempFull=0,roadAt=0,minuteAt=0,lastShown={},TEMP_MS=2*MIN,ROAD_MS=6*MIN,TEMP_KM=110;
function kmBetween(a,b,c,d){var x=(d-b)*Math.cos((a+c)*Math.PI/360);return 111.2*Math.sqrt((c-a)*(c-a)+x*x)}
function countiesInView(){
 if(!countyOn||!place||!map.hasLayer(counties))return[];
 var a=openArea(),nw=map.containerPointToLatLng([a.left,a.top]),se=map.containerPointToLatLng([a.right,a.bottom]);
 return COUNTIES.filter(function(c){return c[1]<nw.lat&&c[1]>se.lat&&c[2]>nw.lng&&c[2]<se.lng})}
function countyStates(){
 var o=[];if(!place||!inUS(place))return o;
 COUNTIES.filter(function(c){return kmBetween(place.lat,place.lon,c[1],c[2])<90}).concat(countiesInView()).forEach(function(c){if(o.indexOf(c[0])<0)o.push(c[0])});return o.slice(0,12)}
function getText(url){
 var c=window.AbortController?new AbortController():null,t=setTimeout(function(){if(c)c.abort()},40000);
 return fetch(url,c?{signal:c.signal}:{}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.text()}).then(function(x){clearTimeout(t);return x},function(e){clearTimeout(t);throw e})}
function loadCountyTemps(){
 var now=Date.now(),e=epoch,st=countyStates();tempAt=now;if(!st.length)return;
 var full=st.join()!==tempStates.join()||now-tempFull>40*MIN,roads=full||now-roadAt>ROAD_MS,iso=function(t){return new Date(t).toISOString().slice(0,16)+'Z'};
 tempStates=st;if(full)tempFull=now;if(roads)roadAt=now;
 var jobs=[[IEM+'/cgi-bin/request/asos.py?data=tmpf&hours='+(full?5:1)+'&tz=UTC&format=onlycomma&latlon=yes&missing=empty&trace=empty'+st.map(function(s){return'&network='+s+'_ASOS'}).join(''),'A']];
 if(roads&&st.length<7)st.forEach(function(s){jobs.push([IEM+'/cgi-bin/request/rwis.py?network='+s+'_RWIS&stations=_ALL&vars=tmpf&what=txt&delim=comma&tz=UTC&gis=yes&sts='+iso(now-(full?230:75)*MIN)+'&ets='+iso(now+MIN),'R'])});
 /* One at a time: the service turns away bursts. */
 (function next(){
  var j=jobs.shift();if(!j||e!==epoch||st!==tempStates)return;
  getText(j[0]).then(function(x){if(e!==epoch||st!==tempStates)return;keep(x,j[1]);nowcast()},function(){
   if(e!==epoch||st!==tempStates||!full)return;if(j[1]==='A'){tempFull=0;tempStates=[];tempAt=Date.now()-TEMP_MS+15000+Math.random()*10000;jobs=[]}})
  .then(function(){setTimeout(next,1200)})})()}
function keep(x,kind){
 var rows=x.trim().split('\n'),h=rows.shift().trim().split(','),ix=function(a,b){return Math.max(h.indexOf(a),h.indexOf(b))},V=ix('valid','obtime'),T=h.indexOf('tmpf'),A=ix('lat','latitude'),O=ix('lon','longitude'),cut=Date.now()/1000-15600;
 if(V<0||T<0)return;
 rows.forEach(function(r){r=r.split(',');var v=parseFloat(r[T]),at=Date.parse(String(r[V]).slice(0,16).replace(' ','T')+':00Z')/1000;
  if(isFinite(v)&&at>cut&&v>-80&&v<135){var s=hist[kind+r[0]]=hist[kind+r[0]]||{lat:+r[A],lon:+r[O],kind:kind,obs:{}};s.obs[at]=v}});
 Object.keys(hist).forEach(function(k){var o=hist[k].obs,n=0;Object.keys(o).forEach(function(t){if(t<cut)delete o[t];else n++});if(!n)delete hist[k]})}
/* The reading closest to a moment, if one is near enough. */
function around(o,t,w){var b=null;o.forEach(function(p){var d=Math.abs(p[0]-t);if(d<=w&&(!b||d<b.d))b={d:d,at:p[0],v:p[1]}});return b}
function nowcast(){
 var now=Date.now()/1000,l=[];minuteAt=Date.now();
 Object.keys(hist).forEach(function(k){
  var s=hist[k],o=Object.keys(s.obs).map(function(t){return[+t,s.obs[t]]}).filter(function(p){return p[0]<now+300}).sort(function(a,b){return a[0]-b[0]}),n=o[o.length-1];if(!n||now-n[0]>5400)return;
  var b=around(o,n[0]-3600,960),t=n[1];if(b)t+=.5*Math.max(-12,Math.min(12,(n[1]-b.v)/(n[0]-b.at)*3600))*Math.max(0,Math.min(2700,now-n[0]))/3600;
  var old=around(o,now-10800,2100);l.push({lat:s.lat,lon:s.lon,kind:s.kind,t:t,d:old?t-old.v:null})});
 /* A broken sensor stands out from all its neighbors. */
 temps=l.filter(function(s){var n=[];l.forEach(function(q){if(q!==s&&Math.abs(q.lat-s.lat)<1)n.push({km:kmBetween(s.lat,s.lon,q.lat,q.lon),t:q.t})});n=n.filter(function(q){return q.km<120}).sort(function(a,b){return a.km-b.km}).slice(0,9).map(function(q){return q.t});n.sort(function(a,b){return a-b});return n.length<3||Math.abs(s.t-n[n.length>>1])<(s.kind==='R'?15:25)});
 drawCities();if(wx){drawHome();refreshTicker(false)}}
function nearest(la,lo){return temps.map(function(s){return{s:s,km:kmBetween(la,lo,s.lat,s.lon)}}).filter(function(x){return x.km<TEMP_KM}).sort(function(a,b){return a.km-b.km}).slice(0,8)}
/* Measured temperature at a spot in the units on screen, or null where no station is close. */
function liveAt(la,lo){var n=nearest(la,lo),t=n.length&&n[0].km<40?blend(n,'t'):null;return t==null?null:metric?(t-32)*5/9:t}
/* Current conditions, with the measured temperature in place of the forecast's. */
function current(){
 var c={},t=liveAt(place.lat,place.lon),k;for(k in wx.current)c[k]=wx.current[k];c.shift=0;if(t==null)return c;
 c.shift=t-c.temperature_2m;c.temperature_2m=t;if(c.apparent_temperature!=null)c.apparent_temperature+=c.shift;if(c.dew_point_2m!=null)c.dew_point_2m=Math.min(c.dew_point_2m,t);return c}
/* Between stations, the nearest four count, closer ones more. */
function blend(near,k){var w=0,v=0,n=0;for(var i=0;i<near.length&&n<4;i++){if(near[i].s[k]==null)continue;var g=1/(near[i].km*near[i].km+25);w+=g;v+=g*near[i].s[k];n++}return n?v/w:null}
function drawCounties(){
 var shown={},list=temps.length&&(page!=='radar'||questTemps)?countiesInView():[],rem=parseFloat(getComputedStyle(document.documentElement).fontSize),a=openArea();
 var pt=function(la,lo){return map.latLngToContainerPoint([la,lo])},box=function(p,w,h){return{l:p.x-w/2,r:p.x+w/2,t:p.y-h/2,b:p.y+h/2}};
 var hit=function(a,b){return a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b},r=document.querySelector('.radar').getBoundingClientRect();
 var taken=shownCities.map(function(c){return box(pt(c.lat,c.lon),(c.name.length*.68+.6)*rem,1.7*rem)});
 taken.push(box(pt(place.lat,place.lon),2*rem,2*rem),{l:r.left,r:r.right,t:r.top,b:r.bottom});
 var cr=$('credit').getBoundingClientRect();if(cr.height)taken.push({l:cr.left,r:cr.right,t:cr.top,b:cr.bottom});
 countyShown=0;var small=zoom<8;$('key').hidden=!list.length;var k=$('key').getBoundingClientRect();if(k.width)taken.push({l:k.left,r:k.right,t:k.top,b:k.bottom});
 list.forEach(function(c){
  var near=nearest(c[1],c[2]),t=blend(near,'t');if(t==null)return;
  /* Middle of the county first, then up or down inside it, then the narrow stacked form. */
  var p=pt(c[1],c[2]),half=Math.abs(pt(c[1]+c[3],c[2]).y-p.y),b=null,narrow=small;
  var fit=function(w,h,xs){var room=Math.max(0,half-h/2);return xs.some(function(dx){return[0,.35,-.35,.7,-.7,1,-1].some(function(o){
   var q=box({x:p.x+dx*rem,y:p.y+o*room},w,h);if(q.l<a.left||q.r>a.right||q.t<a.top||q.b>a.bottom-1.8*rem||taken.some(function(x){return hit(q,x)}))return false;b=q;return true})})};
  if(small||!fit(5.2*rem,2*rem,[0,1,-1])){narrow=true;fit(2.8*rem,2.9*rem,[0,1.2,-1.2,2.2,-2.2])}
  if(!b)return;taken.push(b);countyShown++;
  var d=blend(near,'d'),n=d==null?null:Math.round(metric?d*5/9:d),m=el('div','county'+(narrow?' small':''));var id=c[0]+c[1]+c[2],now=F(t);shown[id]=now;m.appendChild(el('b',lastShown[id]&&lastShown[id]!==now?'new':'',now));
  if(n!=null)m.appendChild(el('span',n>0?'up':n<0?'down':'same',n?String(Math.abs(n)):'0'));
  L.marker(map.containerPointToLatLng([(b.l+b.r)/2,(b.t+b.b)/2]),{pane:'names',interactive:false,keyboard:false,icon:L.divIcon({className:'',iconSize:[0,0],html:m})}).addTo(cityLayer)});
 lastShown=shown;$('ktime').textContent=hm(Date.now()/1000);$('key').hidden=!countyShown;$('key').title=countyShown+' of '+list.length+' counties';$('cbtn').textContent=countyOn?'Hide temps':'Show temps'}

/* ---------- radar loop ---------- */
var radarAt=0,futureAt=0,player=new RadarPlayer(map,'radar',showRadar);
$('scale').style.background=player.gradient;
var IEM='https://mesonet.agron.iastate.edu';
function stamp(sec){return new Date(sec*1000).toISOString().replace(/\D/g,'').slice(0,12)}
function radarSource(){
 if(conus(place)){
  /* Ask for each scan by its exact time: the times shown are true, and old scans never download twice. */
  return getJSON(IEM+'/data/gis/images/4326/USCOMP/n0q_0.json?t='+Math.floor(Date.now()/RADAR_MS)).then(function(j){return Date.parse(j.meta.valid)/1000}).catch(function(){return NaN}).then(function(t){
   if(!t)t=Math.floor(Date.now()/(5*MIN))*300-300;
   var list=[];for(var m=45;m>=0;m-=5)list.push({time:t-m*60,url:IEM+'/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-'+stamp(t-m*60)+'/{z}/{x}/{y}.png'});
   return{list:list,kind:'n0q',max:10,coarser:0,credit:'Radar: NOAA/NWS NEXRAD via Iowa Environmental Mesonet'}})}
 return getJSON('https://api.rainviewer.com/public/weather-maps.json').then(function(j){
  /* RainViewer allows 100 requests a minute and stops at zoom 7, so: few frames, large tiles. */
  return{list:j.radar.past.slice(-4).map(function(f){return{time:f.time,url:j.host+f.path+'/512/{z}/{x}/{y}/2/1_1.png'}}),kind:'blue',max:8,coarser:0,big:true,credit:'Radar: RainViewer'}})}
/* NOAA's HRRR storm model: every 30 minutes out to 18 hours from the newest run, then hourly to 48 from the last long run. */
function futureSource(){
 if(!conus(place))return Promise.resolve([]);
 var run=function(f){return getJSON(IEM+'/data/gis/images/4326/hrrr/refd_'+f+'.json?t='+Math.floor(Date.now()/MIN)).then(function(j){return Date.parse(j.model_init_utc)/1000}).catch(function(){return NaN})};
 return Promise.all([run('1080'),run('2880')]).then(function(init){
  var out=[],now=Date.now()/1000,last=now;
  var add=function(start,h){var m=('000'+Math.round(h*60)).slice(-4);last=start+h*3600;out.push({time:last,url:IEM+'/cache/tile.py/1.0.0/hrrr::REFD-F'+m+'-'+stamp(start)+'/{z}/{x}/{y}.png'})};
  if(init[0])for(var h=.5;h<=18;h+=.5)if(init[0]+h*3600>now)add(init[0],h);
  if(init[1])for(var k=1;k<=48;k++)if(init[1]+k*3600>=last+3600)add(init[1],k);
  if(!out.length)throw new Error('no model run');
  return out})}
function loadRadar(){
 var e=epoch,z=zoom;radarAt=Date.now();
 return radarSource().then(function(src){
  if(e!==epoch||z!==zoom)return;
  if(!src.list.length)throw new Error('no frames');
  player.load('past',src.list,src,function(ok){
   if(!ok)return radarFailed();
   player.ready();radarCredit=src.credit;credits();
   if(!futureAt)loadFuture()})
 }).catch(function(){if(e===epoch&&z===zoom){radarFailed();if(!futureAt)loadFuture()}})}
function loadFuture(){
 var e=epoch,z=zoom,again=function(){futureAt=Date.now()-FUTURE_MS+MIN};futureAt=Date.now();
 futureSource().then(function(list){if(e!==epoch||z!==zoom||!list.length)return;
  /* The model grid is about 3 km, so coarser tiles lose nothing and spare the TV's memory. */
  player.load('future',list,{kind:'n0q',max:6,coarser:1},function(ok){if(!ok)again();else credits()})}).catch(function(){if(e===epoch)again()})}
var radarCredit='';
function credits(){$('credit').textContent=[radarCredit,player.has('future')?'Future radar: NOAA HRRR':'','Forecast: '+(wx&&wx.source||'Open-Meteo'),inUS(place)?'Alerts: NWS':'',nearby.length?'Local readings: state DOTs, NWS':'','Map: US Census, Natural Earth, GeoNames'].filter(Boolean).join('  ·  ')}
function radarFailed(){
 radarAt=Date.now()-RADAR_MS+MIN; /* try again in a minute */
 if(!player.has('past')){player.drop();$('rlabel').textContent='Radar unavailable, retrying';$('rtime').textContent=''}}
function clearRadar(keep){if(!keep)player.drop();player.clear();player.unready();futureAt=0;radarText('Loading radar','');$('done').style.width=$('ahead').style.width='0'}
var radarShown='';
function radarText(a,b){if(a+b===radarShown)return;radarShown=a+b;$('rlabel').textContent=a;$('rtime').textContent=b}
function age(s){var m=Math.floor(s/60);return m<1?'just in':m+' min ago'}
function showRadar(s){
 var now=Date.now()/1000,step=s.future?900:300,t=s.latest?s.newest:(s.future?Math.ceil:Math.floor)(s.time/step)*step;
 document.querySelector('.radar').className='radar'+(s.future?' ahead':'');
 if(questReady&&page==='radar'){
  $('qscrub').value=Math.round(1000*s.pos);$('qscrub').setAttribute('aria-valuetext',(s.future?'Forecast ':'Observed ')+hm(t));
  $('qfuture').hidden=!player.has('future')
 }
 radarText(s.future?'Future radar, +'+Math.max(1,Math.round((s.time-now)/3600))+' hr':now-s.newest>25*60?'Radar delayed':s.latest?'Live radar, '+age(now-s.newest):'Past radar',(isToday(t)?'':fmt(t,{weekday:'short'})+' ')+hm(t));
 $('track').style.background='linear-gradient(90deg,#17603a '+s.now*100+'%,#5a1c56 '+s.now*100+'%)';
 $('done').style.width=Math.min(s.pos,s.now)*100+'%';$('ahead').style.left=s.now*100+'%';$('ahead').style.width=Math.max(0,s.pos-s.now)*100+'%'}

/* ---------- weather and alerts ---------- */
function units(){return metric?'&temperature_unit=celsius&wind_speed_unit=kmh':'&temperature_unit=fahrenheit&wind_speed_unit=mph'}
var weatherTry=0;
function nwsPoint(){return (+(+place.lat).toFixed(4))+','+(+(+place.lon).toFixed(4))}
function nwsCode(t){t=t.toLowerCase();
 return /thunder/.test(t)?95:/freezing|sleet|ice/.test(t)?66:/snow|flurr|blizzard/.test(t)?(/shower/.test(t)?85:/heavy|blizzard/.test(t)?75:/light|flurr/.test(t)?71:73):/drizzle/.test(t)?51:/shower/.test(t)?80:/rain/.test(t)?(/heavy/.test(t)?65:/light/.test(t)?61:63):/fog|haze|smoke/.test(t)?45:/partly|mostly sunny|mostly clear/.test(t)?2:/cloud|overcast/.test(t)?3:/sunny|clear|fair/.test(t)?0:3}
/* Backup forecast for US locations, reshaped to match Open-Meteo. */
function nwsWeather(){
 var C=function(f){return metric?(f-32)*5/9:f},W=function(t){var n=(t||'').match(/\d+/g);return n?n[n.length-1]*(metric?1.609:1):0};
 return nwsHere().then(function(p){
  return Promise.all([getJSON(p.forecastHourly),getJSON(p.forecast)]).then(function(a){
   var now=Date.now()/1000,h=a[0].properties.periods.filter(function(x){return Date.parse(x.endTime)/1000>now}),c=h[0],byDay={},order=[];
   var pop=function(x){return x.probabilityOfPrecipitation&&x.probabilityOfPrecipitation.value||0};
   a[1].properties.periods.forEach(function(x){var k=x.startTime.slice(0,10);
    if(!x.isDaytime&&+x.startTime.slice(11,13)<6)k=new Date(Date.parse(k)-864e5).toISOString().slice(0,10);
    if(!byDay[k]){byDay[k]={t:Date.parse(k+'T00:00:00'+x.startTime.slice(19))/1000,rain:0};order.push(k)}
    var d=byDay[k];d.rain=Math.max(d.rain,pop(x));if(x.isDaytime){d.hi=x.temperature;d.code=nwsCode(x.shortForecast)}else{d.lo=x.temperature;if(d.code==null)d.code=nwsCode(x.shortForecast)}});
   var hourly=function(k){return h.filter(function(x){return x.startTime.slice(0,10)===k}).map(function(x){return x.temperature})};
   var ds=order.map(function(k){var d=byDay[k],t=hourly(k);if(d.hi==null&&t.length)d.hi=Math.max.apply(null,t);if(d.lo==null&&t.length)d.lo=Math.min.apply(null,t);return d}).filter(function(d){return d.hi!=null&&d.lo!=null}).slice(0,7);
   var pick=function(k){return ds.map(function(d){return d[k]})};
   return{source:'NWS',timezone:p.timeZone,
    current:{temperature_2m:C(c.temperature),relative_humidity_2m:c.relativeHumidity&&c.relativeHumidity.value,is_day:+c.isDaytime,weather_code:nwsCode(c.shortForecast),wind_speed_10m:W(c.windSpeed),wind_direction_10m:Math.max(0,['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'].indexOf(c.windDirection))*22.5,dew_point_2m:c.dewpoint&&c.dewpoint.value!=null?C(c.dewpoint.value*9/5+32):null},
    hourly:{time:h.map(function(x){return Date.parse(x.startTime)/1000}),temperature_2m:h.map(function(x){return C(x.temperature)}),precipitation_probability:h.map(pop),weather_code:h.map(function(x){return nwsCode(x.shortForecast)}),is_day:h.map(function(x){return +x.isDaytime})},
    daily:{time:pick('t'),weather_code:pick('code'),temperature_2m_max:ds.map(function(d){return C(d.hi)}),temperature_2m_min:ds.map(function(d){return C(d.lo)}),precipitation_probability_max:pick('rain'),sunrise:[],sunset:[]}}})})}
function loadWeather(){
 var e=epoch;weatherTry=Date.now();
 var url='https://api.open-meteo.com/v1/forecast?latitude='+place.lat+'&longitude='+place.lon+
 '&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m'+
 '&hourly=temperature_2m,precipitation_probability,weather_code,is_day,cloud_cover,visibility,uv_index,snow_depth'+
 '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,rain_sum,showers_sum,snowfall_sum,wind_gusts_10m_max'+units()+'&precipitation_unit='+(metric?'mm':'inch')+'&timezone=auto&forecast_days=16&timeformat=unixtime';
 getJSON(url).catch(function(x){if(e===epoch&&inUS(place))return nwsWeather();throw x}).then(function(j){if(e!==epoch)return;var first=!wx;wx=j;credits();wxAt=Date.now();wxFail=false;tick();drawStrip();drawHome();if(first){segIndex=liveAlerts().some(urgent)?0:1;renderSegment()}refreshTicker(first)})
 .catch(function(){if(e!==epoch)return;wxFail=true;weatherTry=Date.now()-WEATHER_MS+30000;drawStrip();drawHome();if(!wx)renderSegment();refreshTicker(false)})}
/* Written forecast from National Weather Service forecasters, US only. */
var texts=[],textTry=0,cityTry=0;
var nwsInfo=null;
function nwsHere(){if(!nwsInfo){var e=epoch;nwsInfo=getJSON('https://api.weather.gov/points/'+nwsPoint()).then(function(p){return p.properties});nwsInfo.catch(function(){if(e===epoch)nwsInfo=null})}return nwsInfo}
function loadText(){
 textTry=Date.now();if(!inUS(place))return;var e=epoch,retry=function(){if(e===epoch)textTry=Date.now()-TEXT_MS+MIN};
 nwsHere().then(function(p){
  getJSON(p.forecast).then(function(j){if(e!==epoch)return;texts=j.properties.periods.map(function(p){return{name:p.name,text:p.detailedForecast,end:Date.parse(p.endTime)}});refreshTicker(false)}).catch(retry);
  getJSON(p.forecastGridData).then(function(j){if(e!==epoch)return;grid=readGrid(j.properties);drawHome();refreshTicker(false)}).catch(retry);
  getJSON(p.observationStations).then(function(j){if(e===epoch)loadNearby(j.features);var f=j.features[0];return getJSON(f.id+'/observations/latest').then(function(o){if(e!==epoch)return;
   var q=o.properties;station={name:f.properties.name.split(/,| - /)[0],at:Date.parse(q.timestamp)/1000,temp:q.temperature.value,bar:q.barometricPressure&&q.barometricPressure.value,vis:q.visibility&&q.visibility.value,km:(f.properties.distance&&f.properties.distance.value||0)/1000};drawHome()})}).catch(function(){})
 }).catch(retry)}

/* ---------- readings from sensors and observers near this place, US ---------- */
var nearby=[],newSnow=[],NEAR_KM=40;
function kmTo(la,lo){return Math.sqrt(Math.pow(la-place.lat,2)+Math.pow((lo-place.lon)*Math.cos(place.lat*Math.PI/180),2))*111.2}
function siteName(n){
 n=n.replace(/\b(MP|Mile ?Post)\b.*$/i,'').replace(/\s*\bat\s*$/i,'').replace(/\s+[-@]\s*|\s*@\s*/g,', ').replace(/[\s,-]+$/,'').trim();
 n=n.replace(/\s+\d+(\.\d+)?\s?[NSEW]{1,3}$/,'').replace(/-\d+ [NSEW]{1,3}$/,''); /* 4NNW: observer's distance from town */
 if(n===n.toUpperCase()&&!/\d/.test(n))n=n.toLowerCase().replace(/\b[a-z]/g,function(c){return c.toUpperCase()});
 return n.replace(/U\.S\.\s*/,'US ')}
function loadNearby(feats){
 /* The weather stations around here tell which states to ask: near a border that is more than one. */
 var e=epoch,states=[],jobs=[],rows=[],snow=[],ok=0;
 feats.slice(0,12).forEach(function(f){var c=f.geometry.coordinates,m=/zones\/county\/([A-Z]{2})C/.exec(f.properties.county||'')||/zones\/forecast\/([A-Z]{2})Z/.exec(f.properties.forecast||'');if(m&&states.indexOf(m[1])<0&&kmTo(c[1],c[0])<90)states.push(m[1])});
 states.slice(0,3).forEach(function(s){['RWIS','ASOS','COOP'].forEach(function(n){jobs.push([s+'_'+n,n])})});
 (function next(){
  var j=jobs.shift();if(e!==epoch)return;
  if(!j){if(!ok)return;nearby=rows.sort(function(a,b){return a.km-b.km});newSnow=snow.sort(function(a,b){return a.km-b.km});refreshTicker(false);return}
  getJSON(IEM+'/api/1/currents.json?network='+j[0]).then(function(r){ok++;r.data.forEach(function(x){
   if(x.lat==null||x.lon==null)return;var km=kmTo(x.lat,x.lon),at=Date.parse(x.utc_valid)/1000,old=Date.now()/1000-at;if(km>NEAR_KM||!(old>-900))return;
   if(j[1]==='COOP'){if(x.snow>=.1&&old<86400)snow.push({name:siteName(x.name),km:km,mm:x.snow*25.4,at:at});return}
   if(old>5400||x.tmpf==null&&x.tsf0==null)return;
   rows.push({name:siteName(x.name),km:km,at:at,temp:x.tmpf,gust:x.gust!=null?x.gust*1.1508:null,wind:x.sknt!=null?x.sknt*1.1508:null,road:x.tsf0!=null?x.tsf0:null,state:x.scond0||''})})}).catch(function(){}).then(next)})()}
function nearLive(){var n=Date.now()/1000;return nearby.filter(function(x){return n-x.at<7200})}
function snowLive(){var n=Date.now()/1000;return newSnow.filter(function(x){return n-x.at<86400})}
function roadText(x){var c=x.state.toLowerCase(),t=F(x.road);return'road '+t+(/^(dry|wet|moist|damp|icy?|snow|frost|slush|black ice|ice watch|ice warning|snow\/ice watch|snow\/ice warning|chemically wet|trace moisture)$/.test(c)?', '+c:x.road<=32?', below freezing':'')}
function F(v){return deg(metric?(v-32)*5/9:v)}
function away(km){return metric?Math.round(km)+' km':Math.round(km/1.609)+' mi'}

/* ---------- the home box ---------- */
/* National Weather Service numbers for the 2.5 km square around this spot, as time slices. */
var grid=null,station=null;
function readGrid(g){
 var out={};['temperature','apparentTemperature','skyCover','windGust','quantitativePrecipitation','iceAccumulation','snowfallAmount','visibility','probabilityOfThunder','probabilityOfPrecipitation'].forEach(function(k){
  out[k]=((g[k]||{}).values||[]).map(function(v){var p=v.validTime.split('/'),d=p[1].match(/P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/),a=Date.parse(p[0])/1000;return{a:a,z:a+(+d[1]||0)*86400+(+d[2]||0)*3600+(+d[3]||0)*60,v:v.value}})});
 return out}
function gridAt(k,t){if(!grid)return null;for(var i=0;i<grid[k].length;i++){var x=grid[k][i];if(x.a<=t&&t<x.z)return x.v}return null}
/* Millimetres between two times, or null where the forecast does not cover them. */
function gridSum(k,from,to){
 if(!grid)return null;var sum=0,seen=0;
 grid[k].forEach(function(x){var a=Math.max(x.a,from),z=Math.min(x.z,to);if(z>a&&x.v!=null){seen+=z-a;sum+=x.v*(z-a)/(x.z-x.a)}});
 return seen<(to-from)*.8?null:sum}
/* Total water includes melted snow, so rain counts only the hours above freezing. */
function gridRain(from,to){
 if(gridSum('quantitativePrecipitation',from,to)===null)return null;var sum=0;
 for(var t=from;t<to;t+=3600){var c=gridAt('temperature',t);if(c===null||c>.5)sum+=gridSum('quantitativePrecipitation',t,Math.min(to,t+3600))||0}return sum}
function gridMax(k,from,to){if(!grid)return null;var m=null;grid[k].forEach(function(x){if(x.z>from&&x.a<to&&x.v!=null)m=Math.max(m===null?-1e9:m,x.v)});return m}
function depth(mm,snow){
 if(mm===null)return'–';var v=metric?(snow?mm/10:mm):mm/25.4,u=metric?(snow?' cm':' mm'):' in';
 if(v<.005)return'None';if(v<(snow?.05:.01))return'Trace';return v.toFixed(snow||metric?1:2)+u}
function sun(day){ /* sunrise and sunset for any date, good to a minute or two */
 var R=Math.PI/180,n=Math.round(day/86400-10957.5-.0008+place.lon/360),J=n-place.lon/360,M=(357.5291+.98560028*J)%360,C=1.9148*Math.sin(M*R)+.02*Math.sin(2*M*R),l=(M+C+282.9372)%360,noon=10957.5+J+.0053*Math.sin(M*R)-.0069*Math.sin(2*l*R),d=Math.asin(Math.sin(l*R)*Math.sin(23.44*R)),w=(Math.sin(-.833*R)-Math.sin(place.lat*R)*Math.sin(d))/(Math.cos(place.lat*R)*Math.cos(d));
 if(Math.abs(w)>1)return null;var h=Math.acos(w)/2/Math.PI;return{rise:(noon-h)*86400,set:(noon+h)*86400}}
function hourNow(k){if(!wx.hourly[k])return null;var n=Date.now()/1000,i=0;while(i<wx.hourly.time.length-1&&wx.hourly.time[i+1]<=n)i++;return wx.hourly[k][i]}
function wetKind(c){return (c>=71&&c<=77)||c===85||c===86?'Snow':c===56||c===57||c===66||c===67?'Ice or sleet':c>=95?'Thunderstorms':c>=51?'Rain':''}
function drawHome(){
 var b=$('home');if(!place)return;b.innerHTML='';b.appendChild(el('h2','','Home right now'));
 if(!wx){b.appendChild(el('p','',wxFail?'The forecast service is not answering. Trying again every 30 seconds.':'Getting the latest conditions'));return}
 var c=current(),now=Date.now()/1000,T=function(v){return v==null?null:metric?v:v*9/5+32},d=days()[0],g=el('div','big');
 g.innerHTML='<b>'+deg(c.temperature_2m)+'</b>'+icon(c.weather_code,c.is_day);b.appendChild(g);
 b.appendChild(el('div','cond',describe(c.weather_code,c.is_day)));
 var feels=c.apparent_temperature!=null?c.apparent_temperature:T(gridAt('apparentTemperature',now)),line=[];if(c.apparent_temperature==null&&feels!=null)feels+=c.shift;
 if(feels!=null)line.push('Feels like '+deg(feels));if(d)line.push('High '+deg(Math.max(d.hi,c.temperature_2m)),'Low '+deg(Math.min(d.lo,c.temperature_2m)));
 var l=el('div','hl');line.forEach(function(x){l.appendChild(el('span','',x))});b.appendChild(l);
 /* amounts */
 var from=Math.floor(now/3600)*3600,D=days(),sumD=function(k,n){var x=D.slice(0,n);if(!x.length||x[0][k]==null)return null;var s=x.reduce(function(a,y){return a+(y[k]||0)},0);return metric?(k==='snow'?s*10:s):s*25.4};
 var t=el('div','amounts'),heads=grid?['','Next 24 hr','Next 3 days']:['','Today','Next 3 days'];
 var rows=[['Snow',grid?gridSum('snowfallAmount',from,from+86400):sumD('snow',1),grid?gridSum('snowfallAmount',from,from+259200):sumD('snow',3),1],['Rain',grid?gridRain(from,from+86400):sumD('wet',1),grid?gridRain(from,from+259200):sumD('wet',3),0]];
 if(grid)rows.push(['Ice',gridSum('iceAccumulation',from,from+86400),gridSum('iceAccumulation',from,from+259200),0]);
 var add=function(a,cls){var r=el('div',cls);a.forEach(function(x,i){r.appendChild(el(i?'b':'span','',x))});t.appendChild(r)};
 add(heads,'h');rows.forEach(function(r){add([r[0],depth(r[1],r[3]),depth(r[2],r[3])],r[0].toLowerCase())});b.appendChild(t);
 /* everything else */
 var vis=hourNow('visibility'),vu=wx.hourly_units&&wx.hourly_units.visibility;if(vis!=null&&vu==='ft')vis*=.3048;if(vis==null)vis=station&&station.km<60&&now-station.at<5400?station.vis:gridAt('visibility',now);
 var sd=hourNow('snow_depth');if(sd!=null&&wx.hourly_units&&wx.hourly_units.snow_depth==='ft')sd*=.3048;
 var gust=c.wind_gusts_10m!=null?c.wind_gusts_10m:gridAt('windGust',now)===null?null:gridAt('windGust',now)*(metric?1:.6214);
 var hpa=c.pressure_msl!=null?c.pressure_msl:null,s=sun(now),cloud=hourNow('cloud_cover'),uv=hourNow('uv_index'),chance=futureHours()[0];if(cloud==null)cloud=gridAt('skyCover',now);
 var bar=hpa!=null?(metric?Math.round(hpa)+' hPa':(hpa*.02953).toFixed(2)+' in'):null,th=gridMax('probabilityOfThunder',now,now+43200);
 var f=el('div','grid');[['Wind',c.wind_speed_10m<1?'Calm':compass(c.wind_direction_10m)+' '+speed(c.wind_speed_10m)],['Gusts',gust==null?null:speed(gust)],['Humidity',c.relative_humidity_2m==null?null:pct(c.relative_humidity_2m)],['Dew point',c.dew_point_2m==null?null:deg(c.dew_point_2m)],
  ['Rain/snow',chance?pct(chance.rain):null],['Thunder',th==null?null:pct(th)],['Clouds',cloud==null?null:pct(cloud)],['Visibility',vis==null?null:metric?Math.round(vis/1000)+' km':(vis/1609<3?(vis/1609).toFixed(1):Math.round(vis/1609))+' mi'],
  ['On ground',sd==null?null:depth(sd*1000,1)],['Pressure',bar],['Sunrise',s&&hm(s.rise)],['Sunset',s&&hm(s.set)],['UV',uv==null?null:String(Math.round(uv))]].filter(function(x){return x[1]}).slice(0,12).forEach(function(x){var r=el('div');r.appendChild(el('span','',x[0]));r.appendChild(el('b','',x[1]));f.appendChild(r)});if(f.children.length>10)f.className='grid tight';b.appendChild(f);
 if(station&&station.temp!=null&&station.km<60&&now-station.at<7200)b.appendChild(el('p','station','Measured at '+station.name+': '+deg(T(station.temp))+' at '+hm(station.at)))}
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
   n.appendChild(el('p','d',(a.description||a.headline||'').replace(/^\.\.\.([^]*?)\.\.\.\s*\.?/,'$1. ').replace(/^\*\s*/,'').replace(/\n\*\s*/g,' ').replace(/\s+/g,' ')));b.appendChild(n)});
  if(l.length>3)b.appendChild(el('p','','Plus '+(l.length-3)+' more, listed below'))}},
 {title:'Right now',when:function(){return !$('homebox').offsetWidth},draw:function(b){
  var c=current(),g=el('div','big');g.innerHTML='<b>'+deg(c.temperature_2m)+'</b>'+icon(c.weather_code,c.is_day);b.appendChild(g);
  b.appendChild(el('div','cond',describe(c.weather_code,c.is_day)));
  var f=el('div','facts');[['Feels like',c.apparent_temperature==null?null:deg(c.apparent_temperature)],['Wind',c.wind_speed_10m<1?'Calm':compass(c.wind_direction_10m)+' '+speed(c.wind_speed_10m)],['Gusts',c.wind_gusts_10m==null?null:speed(c.wind_gusts_10m)],['Humidity',pct(c.relative_humidity_2m)],['Dew point',deg(c.dew_point_2m)],['Pressure',c.pressure_msl==null?null:metric?Math.round(c.pressure_msl)+' hPa':(c.pressure_msl*.02953).toFixed(2)+' in']]
  .filter(function(r){return r[1]!=null}).forEach(function(r){var d=el('div');d.appendChild(el('span','',r[0]));d.appendChild(el('b','',r[1]));f.appendChild(d)});b.appendChild(f)}},
 {title:'Next 8 hours',draw:function(b){
  var w=el('div','hours');futureHours().slice(0,8).forEach(function(h,i){var r=el('div','row');r.innerHTML='<span class="t">'+(i?fmt(h.t,{hour:'numeric'}):'Now')+'</span>'+icon(h.code,h.day)+'<span class="deg">'+deg(i?h.temp:current().temperature_2m)+'</span><span class="rain">'+pct(h.rain)+' rain</span>';
   if((h.code>=71&&h.code<=77)||h.code===85||h.code===86)r.lastChild.textContent=pct(h.rain)+' snow';w.appendChild(r)});b.appendChild(w)}},
 {title:'The next 2 days',when:function(){return wx&&futureHours().length>24},draw:function(b){
  var h=futureHours(),w=el('div','hours'),part={6:'morning',12:'afternoon',18:'evening',0:'overnight'},rows=[];
  h.forEach(function(x,i){var hr=+fmt(x.t,{hour:'numeric',hourCycle:'h23'})%24;if(part[hr]&&rows.length<8){
   var six=h.slice(i,i+6);rows.push({n:fmt(hr===0?x.t-3600:x.t,{weekday:'short'})+' '+part[hr],mid:six[Math.min(3,six.length-1)],worst:six.reduce(function(a,c){return c.code>a.code?c:a}),rain:Math.max.apply(null,six.map(function(c){return c.rain||0}))})}});
  rows.forEach(function(x){var r=el('div','row part');r.innerHTML='<span class="t">'+x.n+'</span>'+icon(x.worst.code,x.mid.day)+'<span class="deg">'+deg(x.mid.temp)+'</span><span class="rain">'+pct(x.rain)+'</span>';w.appendChild(r)});b.appendChild(w)}},
 {title:'Rain, snow and wind',when:function(){return wx&&days()[0]&&(grid||days()[0].gust!=null)},draw:function(b){
  var w=el('div','days');days().slice(0,7).forEach(function(x){
   var r=el('div','row'),a=[],from=Math.max(x.t,Math.floor(Date.now()/3600000)*3600),to=x.t+86400,k=metric?1:25.4;
   var snow=gridSum('snowfallAmount',from,to),wet=gridRain(from,to),ice=gridSum('iceAccumulation',from,to),gust=gridMax('windGust',from,to);
   if(snow===null&&x.snow!=null)snow=x.snow*(metric?10:25.4);if(wet===null&&x.wet!=null)wet=x.wet*k;gust=gust===null?x.gust:gust*(metric?1:.6214);
   if(snow>1.2)a.push(depth(snow,1)+' snow');if(ice>.25)a.push(depth(ice,0)+' ice');if(wet>.25&&a.length<2)a.push(depth(wet,0)+' rain');
   r.innerHTML='<span class="t">'+dayName(x.t)+'</span><span class="amt"></span><span class="gust"></span>';
   r.children[1].innerHTML=a.join('<br>')||(snow===null&&wet===null?pct(x.rain)+' chance':'Dry');r.children[2].textContent=gust==null?'':'Gusts '+Math.round(gust);w.appendChild(r)});b.appendChild(w)}},
 {title:'Measured near you',when:function(){return nearLive().length+snowLive().length>0},draw:function(b){
  var w=el('div','near'),sn=snowLive().slice(0,3);
  sn.forEach(function(x){add(x.name,away(x.km)+' away, at '+hm(x.at),depth(x.mm,1)+' new snow','snow')});
  /* Road sensors first, then the nearest of the rest, shown nearest first. */
  var l=nearLive(),r=l.filter(function(x){return x.road!==null}).slice(0,4);l.forEach(function(x){if(r.length<7-sn.length&&r.indexOf(x)<0)r.push(x)});
  r.slice(0,7-sn.length).sort(function(a,b){return a.km-b.km}).forEach(function(x){
   add(x.name,away(x.km)+(x.road!==null?', '+roadText(x):x.gust>=15?', gusts '+speed(metric?x.gust*1.609:x.gust):x.wind!=null?', '+(x.wind<1?'calm':'wind '+speed(metric?x.wind*1.609:x.wind)):''),x.temp==null?'':F(x.temp),x.road!==null&&x.road<=32?'cold':'')});
  function add(n,s,v,cls){var r=el('div','site '+cls),t=el('div');t.appendChild(el('b','',n));t.appendChild(el('span','',s));r.appendChild(t);r.appendChild(el('i','',v));w.appendChild(r)}
  b.appendChild(w)}},
 {title:'Forecast in detail',stay:20000,when:function(){return liveTexts().length},draw:function(b){
  /* one period at a time in large type, moving on each time this panel comes round */
  var l=liveTexts().slice(0,4),t=l[textPage++%l.length],n=el('div','words');n.appendChild(el('h3','',t.name));n.appendChild(el('p','',t.text));b.appendChild(n)}}
];
var segIndex=1,segAt=0,textPage=0;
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
function n0(){return Math.floor(Date.now()/3600000)*3600}
function weatherItems(){
 var out=[],l=liveAlerts();
 l.forEach(function(a){out.push(a.event+(until(a)?', '+until(a).charAt(0).toLowerCase()+until(a).slice(1):'')+(a.areaDesc?' for '+a.areaDesc.split(';').slice(0,4).join(','):''))});
 if(alertState==='failed')out.push('Weather alerts are not updating. Check another source for warnings');
 if(wx){
  if(Date.now()-wxAt>30*MIN)out.push('Conditions last updated at '+hm(wxAt/1000));
  var c=current(),d=days(),h=futureHours();
  out.push(place.name+': '+deg(c.temperature_2m)+' and '+describe(c.weather_code,c.is_day).toLowerCase()+(c.apparent_temperature==null?'':', feels like '+deg(c.apparent_temperature)));
  if(d[0])out.push('Today: '+describe(d[0].code,1).toLowerCase()+', high '+deg(d[0].hi)+', low '+deg(d[0].lo));
  var wet=h.slice(0,24).filter(function(x){return x.rain>=50})[0];
  out.push(wet?'Best chance of precipitation starts around '+fmt(wet.t,{hour:'numeric'})+' ('+pct(wet.rain)+')':'Precipitation chance peaks at '+pct(Math.max.apply(null,h.slice(0,24).map(function(x){return x.rain||0})))+' over the next 24 hours');
  if(d[1])out.push('Tomorrow: '+describe(d[1].code,1).toLowerCase()+', high '+deg(d[1].hi)+', low '+deg(d[1].lo));
  if(ticks('roads')){snowLive().slice(0,2).forEach(function(x){out.push('New snow measured at '+x.name+': '+depth(x.mm,1))});
  nearLive().filter(function(x){return x.road!==null}).slice(0,2).forEach(function(x){out.push(x.name+': '+roadText(x))})}
  var sn=gridSum('snowfallAmount',n0(),n0()+86400);if(sn>1.2)out.push('Snow expected at home in the next 24 hours: '+depth(sn,1));
  if(ticks('words'))liveTexts().slice(0,4).forEach(function(t){out.push(t.name+': '+t.text)});
  if(d.length>7){var a=d.slice(1),hot=a.reduce(function(p,x){return x.hi>p.hi?x:p}),cold=a.reduce(function(p,x){return x.lo<p.lo?x:p});
   out.push('Looking ahead: warmest '+longDay(hot.t)+' at '+deg(hot.hi)+', coldest '+longDay(cold.t)+' at '+deg(cold.lo))}
  var n=Date.now()/1000,s=[];d.slice(0,2).forEach(function(x){s.push(['Sunrise',x.rise],['Sunset',x.set])});s=s.filter(function(x){return x[1]>n})[0];
  if(s)out.push(s[0]+' at '+hm(s[1]))}
 if(ticks('cities'))shownCities.forEach(function(c){var t=liveAt(c.lat,c.lon);if(t==null)t=c.t;if(t!=null&&c.name!==place.name)out.push(c.name+' '+deg(t)+(c.code==null?'':', '+describe(c.code,c.day).toLowerCase()))});
 if(!out.length)out.push(wxFail?'Waiting for the weather service to answer':'Getting the latest weather');
 return out}
/* ---------- what the ticker carries besides the weather ---------- */
var KINDS=[['words','Written forecast'],['roads','Roads and measured snow'],['cities','Nearby cities'],['nfl','NFL scores'],['beer','Beer news'],['whiskey','Whiskey news'],['prices','Whiskey prices'],['jokes','Jokes'],['facts','Beer and whiskey facts'],['day','On this day'],['moon','Moon and countdowns']];
var offKinds=store.get('tickerOff')||[],ownLines=store.get('ownLines')||[],news=store.get('news')||{},turn={},NEWS_MS=30*MIN,newsAt=0;
var jokes=Fun.shuffle(Fun.jokes,Math.floor(Date.now()/864e5)),facts=Fun.shuffle(Fun.facts,Math.floor(Date.now()/864e5)+7),bottles=Fun.shuffle(PRICES.list,Math.floor(Date.now()/864e5)+3);
function ticks(k){return offKinds.indexOf(k)<0}
/* The next few from a list, carrying on where the last pass of the ticker stopped. */
function some(k,l,n){var o=[],s=turn[k]||0;for(var i=0;i<Math.min(n,l.length);i++)o.push(l[(s+i)%l.length]);turn[k]=l.length?(s+n)%l.length:0;return o}
function plain(t){return(new DOMParser().parseFromString(String(t),'text/html').body.textContent||'').replace(/\s+/g,' ').trim()}
function loadNews(){
 newsAt=Date.now();
 ['beer','whiskey'].forEach(function(k){if(!ticks(k))return;Fun.news[k].forEach(function(s){
  getJSON('https://'+s[1]+'/wp-json/wp/v2/posts?per_page=5&_fields=title,date_gmt').then(function(l){
   news[s[1]]=l.map(function(p){return{text:plain(p.title.rendered),at:Date.parse(p.date_gmt+'Z')}}).filter(function(p){return p.text&&p.text.length<170&&p.at});
   store.set('news',news)}).catch(function(){})})});
 if(ticks('day')){var d=new Date(),k=('0'+(d.getMonth()+1)).slice(-2)+'/'+('0'+d.getDate()).slice(-2);
  if(!news.day||news.day.k!==k)getJSON('https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/'+k).then(function(j){news.day={k:k,list:j.selected.map(function(x){return x.year+': '+plain(x.text)}).filter(function(t){return t.length<190})};store.set('news',news)}).catch(function(){})}}
/* NFL: every half minute while a game is on, otherwise every ten. A score on screen changes where it stands. */
var games=[],scoreAt=0,scoreGot=0;
function gameOn(){var n=Date.now();return games.some(function(g){return g.state==='in'||g.state==='pre'&&n>g.at-5*MIN&&n<g.at+240*MIN})}
function loadScores(){
 scoreAt=Date.now();
 getJSON('https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard').then(function(j){
  games=(j.events||[]).map(function(e){
   var c=e.competitions[0],t={};c.competitors.forEach(function(x){t[x.homeAway]={name:x.team.shortDisplayName||x.team.displayName,score:x.score}});
   return{id:String(e.id),at:Date.parse(e.date),state:e.status.type.state,done:/FINAL/.test(e.status.type.name),status:e.status.type.shortDetail||'',tbd:c.timeValid===false,home:t.home,away:t.away}
  }).filter(function(g){return g.home&&g.away&&g.home.name!=='TBD'&&g.away.name!=='TBD'});
  var first=!scoreGot;scoreGot=Date.now();
  var by={};games.forEach(function(g){by[g.id]=g});pieces.forEach(function(p,i){[].forEach.call(p.n.querySelectorAll('[data-g]'),function(n){rescore(p,i,n,by[n.getAttribute('data-g')])})});
  if(first&&queue.length&&!liveAlerts().some(urgent)&&!queue.some(function(t){return t.id}))scoreItems().forEach(function(t){queue.splice(Math.floor(Math.random()*(queue.length+1)),0,t)})}).catch(function(){})}
/* Change a score in place without nudging anything in view: hold its width, and if it needs more room than it has, either move
   the text still waiting off screen or leave it for the next pass. */
function rescore(p,i,n,g){
 var t=g&&gameText(g),was=n.lastChild.nodeValue;if(!t||was===t)return;
 var r=n.getBoundingClientRect(),label=n.firstChild.textContent;if(r.right<0)return;
 n.style.minWidth=r.width+'px';n.firstChild.textContent=g.state==='in'?'NFL live':'NFL';n.lastChild.nodeValue=t;
 var more=p.n.offsetWidth-p.w;if(more<=0)return;
 if(r.right<$('ticker').getBoundingClientRect().right){n.firstChild.textContent=label;n.lastChild.nodeValue=was;return}
 p.w+=more;pieces.slice(i+1).forEach(function(q){var x=pieceAt(q)+more;if(q.go)q.go.cancel();q.n.style.transition='none';slide(q,x)})}
function gameText(g){
 var a=g.away,h=g.home;
 if(g.state==='pre')return a.name+' at '+h.name+', '+(g.tbd?fmt(g.at/1000,{weekday:'short'})+', time to be set':fmt(g.at/1000,{weekday:'short',hour:'numeric',minute:'2-digit'}));
 if(g.state==='post'&&!g.done)return a.name+' at '+h.name+': '+g.status.toLowerCase();
 var top=+h.score>+a.score?h:a,low=top===h?a:h;return top.name+' '+top.score+', '+low.name+' '+low.score+' ('+g.status+')'}
/* Games being played, then finished ones from the last few days, then a few still to come. */
function scoreItems(){
 var n=Date.now(),pick=function(st){return games.filter(function(g){return g.state===st}).sort(function(a,b){return a.at-b.at})};
 if(!ticks('nfl'))return[];
 var l=(n-scoreGot<10*MIN?pick('in'):[]).concat(pick('post').filter(function(g){return n-g.at<4*864e5}).reverse(),pick('pre').filter(function(g){return g.at>n-6*36e5&&g.at-n<8*864e5}).slice(0,5));
 return l.map(scoreItem)}
function scoreItem(g){return{label:g.state==='in'?'NFL live':'NFL',text:gameText(g),id:g.id}}
function headlines(k){
 var l=[];Fun.news[k].forEach(function(s){(news[s[1]]||[]).forEach(function(p){if(Date.now()-p.at<21*864e5)l.push({text:p.text+' ('+s[0]+')',at:p.at})})});
 return l.sort(function(a,b){return b.at-a.at}).slice(0,12).map(function(x){return x.text})}
function money(v){return'$'+(v>=100&&v%1===0?v:v.toFixed(2))}
function today(){var d=new Date();return('0'+(d.getMonth()+1)).slice(-2)+'/'+('0'+d.getDate()).slice(-2)}
function extraItems(){
 var g=[],add=function(k,label,l,n){if(ticks(k)&&l.length)g.push(some(k,l,n).map(function(t){return{label:label,text:t}}))};
 if(ownLines.length)g.push(ownLines.map(function(t){return{label:'',text:t}}));
 add('beer','Beer news',headlines('beer'),3);add('whiskey','Whiskey news',headlines('whiskey'),3);
 if(ticks('prices'))g.push([{label:'Whiskey prices',text:some('prices',bottles,5).map(function(b){return b[0]+' '+money(b[1])}).join(', ')+' (750 ml, what Iowa stores pay, '+new Date(PRICES.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',year:'numeric'})+')'}]);
 add('jokes','Joke',jokes,2);add('facts','Did you know',facts,2);
 if(news.day&&news.day.k===today())add('day','On this day',news.day.list,2);
 if(ticks('moon'))g.push([{label:'Moon',text:Fun.moon(Date.now())}],some('count',Fun.countdowns(new Date()),1).map(function(t){return{label:'',text:t}}));
 return[].concat.apply([],g)}
function tickerItems(){
 var w=weatherItems().map(function(t){return{label:'',text:t}});
 if(liveAlerts().some(urgent))return w; /* warnings: weather only */
 /* Alerts lead. Everything else is drawn at random, avoiding two of a kind in a row where it can. */
 var lead=liveAlerts().length,out=w.slice(0,lead),bag=w.slice(lead).concat(extraItems(),scoreItems()),last='';
 while(bag.length){
  var k=0;for(var go=0;go<6;go++){k=Math.floor(Math.random()*bag.length);if(kind(bag[k])!==last)break}
  last=kind(bag[k]);out.push(bag.splice(k,1)[0])}
 return out}
function kind(t){return t.id?'nfl':t.label||'weather'}
function longDay(t){return fmt(t+43200,{weekday:'long',month:'short',day:'numeric'})}
function tickerNode(t){var n=el('span','',t.label?'':t.text);if(t.id)n.setAttribute('data-g',t.id);if(t.label){n.appendChild(el('b','',t.label));n.appendChild(document.createTextNode(t.text))}return n}
/* The ticker is a chain of short pieces. Each gets one long, steady slide that the browser's graphics layer runs by itself,
   so the text keeps gliding while the page is busy drawing radar. Nothing that is in view is ever moved by hand. */
var pieces=[],queue=[],queueHad='',pace=120;
function timeNow(){return document.timeline&&document.timeline.currentTime!=null?document.timeline.currentTime:performance.now()}
function pieceAt(p){return p.x-pace*(timeNow()-p.t)/1000}
function edge(){return $('ticker').querySelector('.run').offsetWidth}
function tag(){var l=liveAlerts(),u=l.some(urgent);$('ticker').className='ticker'+(u?' severe':'');$('tag').textContent=u?'Warning':l.length?'Alert':'Now'}
function slide(p,x){
 p.x=x;p.t=timeNow();p.w=p.n.offsetWidth;var far=x+p.w+edge()*2,to=function(v){return'translate3d('+v+'px,0,0)'};
 if(p.n.animate&&document.timeline){p.go=p.n.animate([{transform:to(x)},{transform:to(x-far)}],{duration:far/pace*1000,fill:'both'});p.go.startTime=p.t}
 else{p.n.style.transform=to(x);p.n.offsetWidth;p.n.style.transition='transform '+far/pace+'s linear';p.n.style.transform=to(x-far)}}
function addPiece(fill,x){var p={n:el('div','piece','')};fill(p.n);$('run').appendChild(p.n);slide(p,x);pieces.push(p);return p}
function drop(p){if(p.go)p.go.cancel();if(p.n.parentNode)p.n.parentNode.removeChild(p.n)}
function had(){return(wx?1:0)+alertState+liveAlerts().map(function(a){return a.event+a.ends}).join()}
function nextItems(n){
 var o=[];if(!queue.length){queue=tickerItems();queueHad=had()}
 while(o.length<n&&queue.length){var t=queue.shift();if(t.id){var g=games.filter(function(x){return x.id===t.id})[0];if(!g)continue;t=scoreItem(g)}o.push(t)}
 return o}
/* Keep text coming for several seconds beyond the right edge, and clear away what has left on the left. */
function flow(){
 if(retired||!place)return;var w=edge();if(!w)return;
 pieces=pieces.filter(function(p){if(pieceAt(p)+p.w>-60)return true;drop(p);return false});
 for(var i=0;i<12;i++){
  var last=pieces[pieces.length-1],end=last?pieceAt(last)+last.w:w;if(end>w+pace*7)break;
  var items=nextItems(6);if(!items.length)continue;
  addPiece(function(n){items.forEach(function(t){n.appendChild(tickerNode(t))})},Math.max(end,w))}}
function buildTicker(){
 pieces.forEach(drop);pieces=[];queue=[];tag();
 /* a whole number of screen dots per frame keeps the letters crisp and the glide even */
 var d=window.devicePixelRatio||1;pace=Math.max(1,Math.round(TICKER_REM_PER_SEC*rootRem*d/60))*60/d;flow()}
function refreshTicker(now){if(now)buildTicker();else{tag();if(had()!==queueHad)queue=[]}}
setInterval(flow,500);
var rootRem=16;

/* ---------- clock and schedule ---------- */
var homeAt=0,lastAlertCount=0;
function tick(){
 var n=Date.now();$('clock').textContent=hm(n/1000);$('date').textContent=fmt(n/1000,{weekday:'long',month:'short',day:'numeric'});
 if(!place)return;
 var c=liveAlerts().length;if(c!==lastAlertCount){lastAlertCount=c;refreshTicker(!liveAlerts().some(urgent)&&$('ticker').classList.contains('severe'))}
 if(n-segAt>(segments[segIndex].stay||SEGMENT_MS)&&!dialog())renderSegment(1);
 if(n-weatherTry>WEATHER_MS)loadWeather();
 if(n-cityTry>CITY_MS)loadCityTemps();
 if(n-tempAt>TEMP_MS)loadCountyTemps();if(temps.length&&n-minuteAt>MIN)nowcast();
 if(n-textTry>TEXT_MS)loadText();
 if(n-newsAt>NEWS_MS)loadNews();
 if(ticks('nfl')&&!document.hidden&&n-scoreAt>(gameOn()?MIN/2:10*MIN))loadScores();
 if(n-homeAt>MIN){homeAt=n;drawHome()}
 if(n-alertTry>ALERT_MS)loadAlerts();
 if(futureAt&&n-futureAt>FUTURE_MS)loadFuture();
 if(n-radarAt>RADAR_MS)loadRadar();}

function go(p,remember){
 if(questReady)questChange();
 if(player.pauseQuest)player.pauseQuest(false);
 place=p;epoch++;hist={};temps=[];tempStates=[];lastShown={};wx=null;wxAt=0;wxFail=false;alerts=[];alertState='none';texts=[];grid=null;station=null;nearby=[];newSnow=[];nwsInfo=null;textPage=0;lastAlertCount=0;segIndex=1;
 if(remember)store.set('place',p);
 var u=params.get('units')||store.get('units');metric=u?u==='metric':!inUS(p);
 $('name').textContent=p.name;$('setup').hidden=true;
 castSync();
 clearRadar();aim();renderSegment();drawStrip();drawHome();buildTicker();loadWeather();loadCityTemps();loadText();loadAlerts();loadRadar();tick()}

/* ---------- setup ---------- */
/* ---------- ticker options ---------- */
function openTicker(){drawTicker();$('tickbox').hidden=false;$('kinds').firstChild.focus()}
function drawTicker(){
 var k=$('kinds');k.innerHTML='';
 KINDS.forEach(function(x){var on=ticks(x[0]),b=el('button',on?'on':'');b.type='button';b.setAttribute('role','switch');b.setAttribute('aria-checked',on);b.appendChild(el('span','',x[1]));b.appendChild(el('i','',on?'On':'Off'));
  b.onclick=function(){on=!on;offKinds=offKinds.filter(function(o){return o!==x[0]});if(!on)offKinds.push(x[0]);store.set('tickerOff',offKinds);castSync();b.className=on?'on':'';b.setAttribute('aria-checked',on);b.lastChild.textContent=on?'On':'Off';if(on){loadNews();if(x[0]==='nfl')loadScores()}buildTicker()};k.appendChild(b)});
 var o=$('own');o.innerHTML='';
 ownLines.forEach(function(t,i){var r=el('div'),b=el('button','','Remove');r.appendChild(el('span','',t));b.type='button';b.setAttribute('aria-label','Remove: '+t);b.onclick=function(){ownLines.splice(i,1);store.set('ownLines',ownLines);castSync();buildTicker();drawTicker();$('line').focus()};r.appendChild(b);o.appendChild(r)})}
function dialog(){return!$('setup').hidden?$('setup'):!$('tickbox').hidden?$('tickbox'):null}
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
$('tbtn').onclick=openTicker;$('cbtn').onclick=function(){countyOn=!countyOn;store.set('counties',countyOn);castSync();if(countyOn)loadCountyTemps();drawCities()};$('tclose').onclick=function(){$('tickbox').hidden=true};
$('lineform').addEventListener('submit',function(e){e.preventDefault();var t=$('line').value.trim();if(!t)return;ownLines.push(t.slice(0,160));ownLines=ownLines.slice(-10);store.set('ownLines',ownLines);castSync();$('line').value='';buildTicker();drawTicker()});
/* Upright phones get "TV view": full screen and turned sideways, ready to mirror to a TV. */
var tipT;function tip(t){$('tip').textContent=t;$('tip').hidden=false;clearTimeout(tipT);tipT=setTimeout(function(){$('tip').hidden=true},6000)}
function upright(){return window.innerHeight>window.innerWidth}
function fullLabel(){$('full').textContent=upright()?'TV view':'Full screen'}
$('full').onclick=function(){
 var w=FRAME?window.parent:window,d=w.document,e=d.documentElement,ask=e.requestFullscreen||e.webkitRequestFullscreen,turn=upright();
 if(d.fullscreenElement||d.webkitFullscreenElement){(d.exitFullscreen||d.webkitExitFullscreen).call(d);return}
 if(!ask){tip(turn?'Turn your phone sideways for the TV view':'Add this page to your home screen for full screen');return}
 var p=ask.call(e),o=w.screen.orientation;
 if(turn){var by=function(){tip('Turn your phone sideways for the TV view')};if(p&&p.then&&o&&o.lock)p.then(function(){return o.lock('landscape')}).catch(by);else by()}};
/* ---------- music: the songs in this repository's music folder, nothing on screen ---------- */
var SONGS='https://api.github.com/repos/jordanclark1985/weather-channel/contents/music',audio=$('audio'),songs=store.get('songs')||[],song=null,musicOn=store.get('music')==='on',soundBlocked=false,misses=0,hintT,missT;
function musicButton(){$('mbtn').hidden=!songs.length;$('mbtn').textContent=musicOn?'Music off':'Music on'}
function soundHint(on){soundBlocked=on;clearTimeout(hintT);$('hint').hidden=!on||RECEIVER;if(on)hintT=setTimeout(function(){$('hint').hidden=true},30000)}
function playSong(url,at){
 if(!musicOn||!songs.length)return;clearTimeout(missT);
 song=songs.indexOf(url)<0?songs[0]:url;audio.src=song;
 if(at>0)audio.addEventListener('loadedmetadata',function f(){audio.removeEventListener('loadedmetadata',f);if(at<audio.duration-5)audio.currentTime=at});
 startSound()}
function startSound(){if(!shown||casting())return;var p=audio.play();if(p&&p.then)p.then(function(){soundHint(false)},function(e){if(e&&e.name==='NotAllowedError')soundHint(true)})}
function nextSong(){playSong(songs[(songs.indexOf(song)+1)%songs.length],0)}
audio.addEventListener('ended',nextSong);
audio.addEventListener('playing',function(){misses=0});
/* Skip a song that will not load. If none will, wait before trying again. */
audio.addEventListener('error',function(){if(!song||!musicOn)return;misses++;clearTimeout(missT);missT=setTimeout(nextSong,misses<songs.length?1000:MIN)});
/* New songs in the folder join by themselves. */
function loadSongs(){
 if(location.protocol==='file:')return;
 getJSON(SONGS).then(function(l){
  songs=l.filter(function(f){return /\.(mp3|m4a|ogg|wav)$/i.test(f.name)}).map(function(f){return'music/'+encodeURIComponent(f.name)});
  store.set('songs',songs);musicButton();
  if(!songs.length){audio.pause();song=null}else if(!song||songs.indexOf(song)<0){var w=store.get('musicAt')||{};playSong(w.song,w.at)}
 }).catch(function(){})}
function setMusic(on){musicOn=on;store.set('music',on?'on':'off');musicButton();castSync();soundHint(false);clearTimeout(missT);if(on){if(song)startSound();else playSong()}else audio.pause()}
function keepPlace(){if(song&&!audio.paused)store.set('musicAt',{song:song,at:audio.currentTime})}
setInterval(keepPlace,5000);window.addEventListener('pagehide',keepPlace);
/* Browsers block sound until something on the page has been pressed: the first press of anything starts it. */
function unblock(){if(soundBlocked&&musicOn)startSound()}
document.addEventListener('click',unblock);document.addEventListener('keydown',unblock);
$('mbtn').onclick=function(e){e.stopPropagation();setMusic(soundBlocked||!musicOn)};
musicButton();if(shown)(function(){var w=store.get('musicAt')||{};playSong(w.song,w.at)})();
loadSongs();setInterval(loadSongs,10*MIN);
function setZoom(z){z=Math.max(5,Math.min(10,z));if(z===zoom||!place)return;var a=openArea();player.zoomed(Math.pow(2,z-zoom),a.x,a.y);zoom=z;store.set('zoom',z);clearRadar(true);aim();loadRadar();loadCityTemps()}
$('zin').onclick=function(){setZoom(zoom+1)};$('zout').onclick=function(){setZoom(zoom-1)};

document.addEventListener('keydown',function(e){
 if(retired){if(screen.frame)screen.frame.contentWindow.focus();return}
 wake();var k=e.key;
 if(questKey(e))return;
 var box=dialog();if(box){
  if(k==='Escape'&&(place||box!==$('setup')))box.hidden=true;
  if(k==='ArrowDown'||k==='ArrowUp'){var f=[].filter.call(box.querySelectorAll('input,button'),function(n){return n.offsetParent}),i=f.indexOf(document.activeElement);f[(i+(k==='ArrowDown'?1:-1)+f.length)%f.length].focus();e.preventDefault()}
  return}
 if(k==='ArrowRight')renderSegment(1);else if(k==='ArrowLeft')renderSegment(-1);
 else if(k==='ArrowUp')setZoom(zoom+1);else if(k==='ArrowDown')setZoom(zoom-1);
 else if(k==='f'||k==='F')$('full').onclick();else if(k==='t'||k==='T')openTicker();else if(k==='c'||k==='C')$('cbtn').onclick();
 else if(k==='l'||k==='L'||(k==='Enter'&&document.activeElement===document.body&&!soundBlocked)){openSetup();e.preventDefault()}});
var idle;function wake(){document.body.classList.remove('idle');clearTimeout(idle);idle=setTimeout(function(){document.body.classList.add('idle')},4000)}
['mousemove','touchstart','click'].forEach(function(n){document.addEventListener(n,wake)});
var rs;function sized(){rootRem=parseFloat(getComputedStyle(document.documentElement).fontSize)||16}
window.addEventListener('resize',function(){sized();fullLabel();clearTimeout(rs);rs=setTimeout(function(){if(place){var b=map.getSize(),o=b.x+'x'+b.y;aim();b=map.getSize();if(b.x+'x'+b.y!==o){clearRadar();loadRadar()}loadCityTemps();buildTicker()}},300)});
function stayAwake(){if(navigator.wakeLock&&document.visibilityState==='visible')navigator.wakeLock.request('screen').catch(function(){})}
document.addEventListener('visibilitychange',stayAwake);document.addEventListener('click',stayAwake);

/* ---------- pick up new versions of this page ---------- */
var VERSION='/*VERSION*/';
/* ---------- casting ---------- */
/* The phone's Cast button starts this page on the TV and sends it the phone's settings. The TV then runs on its own; what
   is changed on the phone while connected changes on the TV too. The id comes from Google's Cast developer console. */
function casting(){return !!(HOST.wxCast&&HOST.wxCast.on())}
function settings(){return{place:place,units:metric?'metric':'imperial',tickerOff:offKinds,ownLines:ownLines,counties:countyOn,music:musicOn}}
function castSync(){if(shown&&!retired&&place&&casting())HOST.wxCast.send(settings())}
/* Settings arriving on the TV. */
function applySettings(d){
 if(!d||typeof d!=='object')return;var p=d.place,moved=false,m=metric;
 if(Array.isArray(d.tickerOff)){offKinds=d.tickerOff.filter(function(k){return typeof k==='string'});store.set('tickerOff',offKinds)}
 if(Array.isArray(d.ownLines)){ownLines=d.ownLines.filter(function(t){return typeof t==='string'}).map(function(t){return t.slice(0,160)}).slice(-10);store.set('ownLines',ownLines)}
 if(typeof d.counties==='boolean'&&d.counties!==countyOn){countyOn=d.counties;store.set('counties',countyOn);if(place)drawCities()}
 if(d.units==='metric'||d.units==='imperial'){store.set('units',d.units);m=d.units==='metric'}
 if(p&&isFinite(p.lat)&&isFinite(p.lon)&&Math.abs(p.lat)<=85&&Math.abs(p.lon)<=180){
  moved=!place||place.lat!==+p.lat||place.lon!==+p.lon||m!==metric;p={name:String(p.name||'Your area').slice(0,60),lat:+p.lat,lon:+p.lon,country:p.country,region:p.region}}
 if(moved&&p)go(p,true);else if(place)buildTicker();
 if(typeof d.music==='boolean'&&d.music!==musicOn)setMusic(d.music)}
function castButton(state){$('cast').hidden=RECEIVER||!state||state==='NO_DEVICES_AVAILABLE';$('cast').textContent=state==='CONNECTED'?'Stop casting':state==='CONNECTING'?'Connecting':'Cast to TV'}
/* Called on the visible screen whenever the connection changes. */
function castChanged(state,note){castButton(state);if(note)tip(note);if(state==='CONNECTED'){audio.pause();soundHint(false);castSync()}else if(state==='NOT_CONNECTED'&&musicOn&&song&&audio.paused&&!RECEIVER)startSound()}
$('cast').onclick=function(e){e.stopPropagation();if(HOST.wxCast)HOST.wxCast.toggle()};
if(RECEIVER)document.body.classList.add('receiver');
function addScript(u){var n=document.createElement('script');n.src=u;document.head.appendChild(n);return n}
if(!FRAME&&RECEIVER){
 window.wxReceiver=true;
 addScript('https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js').onload=function(){
  var F=window.cast.framework,x=F.CastReceiverContext.getInstance(),o=new F.CastReceiverOptions();
  o.disableIdleTimeout=true;o.skipPlayersLoad=true;o.customNamespaces={};o.customNamespaces[CAST_NS]=F.system.MessageType.JSON;
  x.addCustomMessageListener(CAST_NS,function(e){screen.app.apply(e.data)});x.start(o)}}
else if(!FRAME&&CAST_ID){
 (function(){
  var ctx=null,state='',session=function(){return ctx&&ctx.getCurrentSession()};
  window.wxCast={
   on:function(){return state==='CONNECTED'},state:function(){return state},
   send:function(d){var s=session();if(s)s.sendMessage(CAST_NS,d).catch(function(){})},
   toggle:function(){
    if(session())return ctx.endCurrentSession(true);
    ctx.requestSession().catch(function(e){if(e!=='cancel')screen.app.cast(state,'Could not reach the TV. Check that it is on the same Wi-Fi.')})}};
  window.__onGCastApiAvailable=function(ok){
   if(!ok)return;var F=window.cast.framework;ctx=F.CastContext.getInstance();
   ctx.setOptions({receiverApplicationId:CAST_ID,autoJoinPolicy:window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED});
   var changed=function(){var s=ctx.getCastState();if(s===state)return;state=s;screen.app.cast(s)};
   ctx.addEventListener(F.CastContextEventType.CAST_STATE_CHANGED,changed);changed()};
  addScript('https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1')})()}

/* ---------- seamless updates ---------- */
/* New versions, and a fresh start once a day for the TV's memory, load out of sight. Once the new screen has its radar,
   weather and temperatures it takes over the ticker, panel and radar position, and fades in. The page itself never reloads,
   so full screen and sound survive. */
window.wxApp={view:function(){return page},version:VERSION,apply:applySettings,cast:castChanged,busy:function(){return !!dialog()},zoom:function(){return zoom},
 state:function(){return{pieces:pieces.map(function(p){return{html:p.n.innerHTML,x:pieceAt(p)}}),ticker:$('ticker').className,tag:$('tag').textContent,seg:segments[segIndex].title,segAt:segAt,radar:player.state()}},
 quiet:function(){keepPlace();shown=false;audio.pause()},
 adopt:function(s){
  buildTicker();$('ticker').className=s.ticker;$('tag').textContent=s.tag;
  var l=s.pieces||(s.run?[{html:s.run,x:s.tx}]:[]); /* the second form comes from versions before the chain */
  if(l.length){pieces.forEach(drop);pieces=[];queue=[];l.forEach(function(q){addPiece(function(n){n.innerHTML=q.html},q.x)});flow()}
  segments.forEach(function(x,i){if(x.title===s.seg)segIndex=i});renderSegment();$('seg').classList.remove('enter');segAt=s.segAt;
  player.adopt(s.radar);shown=true;if(HOST.wxCast)castButton(HOST.wxCast.state());musicOn=store.get('music')==='on';musicButton();var w=store.get('musicAt')||{};playSong(w.song,w.at)},
 retire:function(){retired=true;musicOn=false;epoch++;place=null;wx=null;hist={};temps=[];news={};player.stop();audio.removeAttribute('src');pieces.forEach(drop);pieces=[];document.body.classList.add('shell')}};
var screen={app:window.wxApp,frame:null,v:VERSION,since:Date.now()},next=null,tries=0;
function prepare(v){
 if(next)return;
 var u=new URLSearchParams(store.get('place')?'':location.search),f=document.createElement('iframe');
 if(params.get('units'))u.set('units',params.get('units'));
 if(screen.app.view)u.set('view',screen.app.view());u.set('zoom',screen.app.zoom());u.set('frame',v);u.set('t',Date.now());
 f.className='screen';f.setAttribute('allow','autoplay; fullscreen; geolocation; screen-wake-lock');f.title='Weather channel';f.src=location.pathname+'?'+u;
 next={frame:f,v:v,timer:setTimeout(giveUp,120000)};document.body.appendChild(f)}
function giveUp(){
 clearTimeout(next.timer);document.body.removeChild(next.frame);var v=next.v;next=null;
 /* If it keeps failing, reload the ordinary way, once the browser really holds the new version. */
 if(++tries<4)return;tries=0;
 fetch(location.href.split('#')[0],{cache:'reload'}).then(function(r){return r.text()}).then(function(t){if(t.indexOf("VERSION='"+v+"'")>0&&!screen.app.busy())location.reload()}).catch(function(){})}
if(!FRAME)window.wxShell={ready:function(w){
 if(!next||next.done||next.frame.contentWindow!==w)return;
 if(w.wxApp.version!==next.v)return giveUp();
 if(screen.app.busy())return;
 var old=screen,s=old.app.state();clearTimeout(next.timer);next.done=true;tries=0;
 old.app.quiet();w.wxApp.adopt(s);screen={app:w.wxApp,frame:next.frame,v:next.v,since:Date.now()};
 next.frame.className='screen on';w.focus();
 setTimeout(function(){next=null;if(old.frame){old.app.retire();document.body.removeChild(old.frame)}else old.app.retire()},1200)}};
function checkVersion(){
 if(location.protocol.indexOf('http')!==0||next||screen.app.busy())return;
 getJSON('version.json?t='+Date.now()).then(function(j){if(j.v&&(j.v!==screen.v||Date.now()-screen.since>24*60*MIN))prepare(j.v)}).catch(function(){})}
if(!FRAME)setInterval(checkVersion,2*MIN);
else{var born=Date.now(),report=setInterval(function(){
 if(shown)return clearInterval(report);var late=Date.now()-born>45000;
 if(wx&&(late?player.has('past'):player.isReady())&&(late||player.has('future')&&(alertState!=='none'&&temps.length||!inUS(place))))window.parent.wxShell.ready(window)},500)}

/*QUEST*/
/* ---------- start ---------- */
sized();fullLabel();wake();stayAwake();
zoom=Math.max(5,Math.min(10,parseInt(params.get('zoom'),10)||store.get('zoom')||(window.innerWidth<1300?7:8)));
map.setView([39,-96],5,{animate:false});
var la=parseFloat(params.get('lat')),lo=parseFloat(params.get('lon')),q=params.get('q'),saved=store.get('place');
if(isFinite(la)&&isFinite(lo)&&Math.abs(la)<=85&&Math.abs(lo)<=180)go({name:params.get('name')||'Your area',lat:la,lon:lo},true);
else if(q)search(q).then(function(r){if(r[0])go(r[0]);else{$('q').value=q;openSetup();$('msg').textContent='No match for “'+q+'”.'}},function(){if(saved)go(saved);else{$('q').value=q;openSetup();$('msg').textContent='Search is not answering. Try again in a moment.'}});
else if(RECEIVER&&!saved)setTimeout(function(){if(!place)go(DEFAULT_PLACE)},6000); /* the phone is about to say where */
else go(saved||DEFAULT_PLACE);
questStart();tick();setInterval(tick,1000);buildTicker();
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){if(place){aim();loadCityTemps();buildTicker()}});
})();
