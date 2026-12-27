/* Runs in the channel closure so every screen uses the same place, units and feeds. */
var questTemps=false,questReady=false, page='', lastMarkup='', pins=[], pinAt=0, pinMetric, pinSeq=0, past='', pastKey='';
var towns=[
 ['Seattle',47.61,-122.33,19,18],['Los Angeles',34.05,-118.24,14,55],
 ['Denver',39.74,-104.99,34,38],['Dallas',32.78,-96.8,49,68],
 ['La Crosse',43.81,-91.25,58,24],['Chicago',41.88,-87.63,69,43],
 ['New York',40.71,-74,87,29],['Miami',25.76,-80.19,87,78],
 ['Anchorage',61.22,-149.9,9,86],['Honolulu',21.31,-157.86,26,86]];
/* Weather service text is wrapped at 69 characters; let the screen wrap it instead. */
function flowQ(x){return safeQ(x).replace(/([^\n])\n(?![\n*]|\s*\n)/g,'$1 ')}
function safeQ(x){return String(x||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function questChange(){
 pastKey='';past='';
 if(page==='usa'||page==='scenes')questPage('local');
 lastMarkup='';setTimeout(questDraw,0)
}
/* Slide over the content area. The warning banner and primary tabs stay available. */
var drawerOpen=false;
function setDrawer(open){
 var panel=$('qmenu'),toggle=$('qmore');
 panel.style.transform='';$('qshade').style.opacity='';
 document.body.classList.remove('dragMenu');
 document.body.classList.toggle('showMenu',open);
 toggle.setAttribute('aria-expanded',String(open));
 if(!open&&panel.contains(document.activeElement))toggle.focus();
 panel.setAttribute('aria-hidden',String(!open));
 panel.toggleAttribute('inert',!open);
 if(open&&!drawerOpen){panel.scrollTop=0;$('qclose').focus({preventScroll:true})}
 drawerOpen=open
}
function drawerKeys(e){
 var buttons=$('qmenu').querySelectorAll('button'),i=Array.prototype.indexOf.call(buttons,e.target);
 if(e.key==='Escape'||e.key==='ArrowRight'){setDrawer(false);e.preventDefault()}
 else if(e.key==='Tab'||e.key==='ArrowUp'||e.key==='ArrowDown'){
  var back=e.key==='ArrowUp'||(e.key==='Tab'&&e.shiftKey);
  buttons[(i+(back?-1:1)+buttons.length)%buttons.length].focus();e.preventDefault()
 }
 return true
}
function installDrawer(){
 var panel=$('qmenu'),shade=$('qshade'),drag=null;
 $('qmore').onclick=function(){setDrawer(!drawerOpen)};
 $('qclose').onclick=shade.onclick=function(){setDrawer(false)};
 function end(cancel){
  if(!drag)return;
  var d=drag;drag=null;
  if(!d.moved)return;
  var commit=!cancel&&Math.abs(d.dx)>Math.min(90,d.width*.28);
  setDrawer(commit?!d.open:d.open)
 }
 document.addEventListener('touchstart',function(e){
  end(true);
  /* The menu button opens it; a swipe on an open screen changes screen instead (questSwipe). */
  if(retired||!drawerOpen||dialog()||e.touches.length!==1)return;
  var t=e.touches[0];
  if(!panel.contains(e.target)&&e.target!==shade)return;
  drag={x:t.clientX,y:t.clientY,width:panel.offsetWidth,open:drawerOpen,dx:0}
 },{passive:true});
 document.addEventListener('touchmove',function(e){
  if(!drag)return;
  if(e.touches.length!==1||!e.cancelable||drag.open!==drawerOpen){end(true);return}
  var t=e.touches[0],dx=t.clientX-drag.x,dy=t.clientY-drag.y;
  if(!drag.moved){
   if(Math.max(Math.abs(dx),Math.abs(dy))<7)return;
   if(Math.abs(dx)<=Math.abs(dy)||(drag.open?dx<0:dx>0)){drag=null;return}
   drag.moved=true;document.body.classList.add('dragMenu')
  }
  e.preventDefault();
  var x=Math.max(0,Math.min(drag.width,(drag.open?0:drag.width)+dx));
  drag.dx=x-(drag.open?0:drag.width);
  panel.style.transform='translateX('+x+'px)';shade.style.opacity=1-x/drag.width
 },{passive:false});
 document.addEventListener('touchend',function(){end(false)});
 document.addEventListener('touchcancel',function(){end(true)})
}
function questPage(p){
 if(['local','usa','days','storm','history','tv','radar','scenes'].indexOf(p)<0)p='local';
 if(RECEIVER)p='tv';
 var adjust=(page==='radar')!==(p==='radar'),bar=(page==='tv')!==(p==='tv');
 page=p;document.body.dataset.quest=p;
 if(bar&&place)buildTicker(); /* the two designs size it differently */
 if(drawerOpen)setDrawer(false);
 $('qnav').hidden=p==='tv';$('qreturn').hidden=p!=='tv'||RECEIVER;
 $('qview').hidden=p==='tv'||p==='radar';$('qcontrols').hidden=p!=='radar';
 if(p!=='radar')player.pauseQuest(false);
 [].forEach.call($('qnav').querySelectorAll('[data-page]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.page===p))});
 $('qcontent').scrollTop=0;lastMarkup='';touchAt=0;
 $('qdots').hidden=p==='tv';$('qdots').innerHTML=VIEWS.map(function(v){return '<i'+(v===p?' class="on"':'')+'></i>'}).join('');
 if(adjust&&place){if(p!=='radar')countyOn=store.get('counties')!==false;clearRadar();aim();loadRadar();loadCityTemps()}
 questDraw()
}
var VIEWS=['usa','local','radar','days','storm','history'];
function questStep(by){questPage(VIEWS[(VIEWS.indexOf(page==='scenes'?'local':page)+by+VIEWS.length)%VIEWS.length])}
/* Swipe left or right anywhere to change screen. On the TV channel it changes the panel instead. The hourly ribbon and
   the radar slider keep their own sideways drag. */
var touchAt=0; /* no redraw under a finger: removing the touched element would lose the end of the swipe */
function questSwipe(){
 ['touchend','touchcancel'].forEach(function(n){document.addEventListener(n,function(){touchAt=0})});
 var from=null;
 function moving(){return page==='tv'?$('seg'):page==='radar'?$('map'):$('qcontent')}
 function put(n,x,ms){n.style.transition=ms?'transform '+ms+'ms ease-out':'none';n.style.transform=x?'translateX('+x+'px)':''}
 function settle(){if(from&&from.on)put(from.el,0,180);from=null}
 document.addEventListener('touchstart',function(e){
  settle();touchAt=Date.now();var t=e.touches[0];
  if(retired||RECEIVER||dialog()||drawerOpen||e.touches.length!==1||e.target.closest('#qhours,.radar,.tools,input,select'))return;
  from={x:t.clientX,y:t.clientY,at:Date.now(),dx:0,el:moving(),page:page}
 },{passive:true});
 document.addEventListener('touchmove',function(e){
  if(!from)return;if(e.touches.length!==1||from.page!==page){settle();return}
  var t=e.touches[0],dx=t.clientX-from.x,dy=t.clientY-from.y;
  if(!from.on){if(Math.max(Math.abs(dx),Math.abs(dy))<9)return;if(Math.abs(dx)<Math.abs(dy)*1.2||!e.cancelable){from=null;return}from.on=true}
  e.preventDefault();from.dx=dx;put(from.el,dx)
 },{passive:false});
 document.addEventListener('touchcancel',settle);
 document.addEventListener('touchend',function(){
  var f=from;if(!f||!f.on){from=null;return}
  if(Math.abs(f.dx)<60&&!(Math.abs(f.dx)>25&&Date.now()-f.at<250)){settle();return}
  from=null;put(f.el,0);var by=f.dx<0?1:-1;
  if(page==='scenes'){var q=$('qsample');q.selectedIndex=(q.selectedIndex+by+q.length)%q.length;questDraw();return}
  if(page==='tv')renderSegment(by);else questStep(by);
  var n=moving();if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  put(n,by*innerWidth);n.offsetWidth;put(n,0,230)
 })
}
function questKey(e){
 if(drawerOpen)return drawerKeys(e);
 if(e.target===$('qsample'))return true;
 if(!questReady||dialog()||page==='tv')return false;
 if(e.target===$('qscrub'))return true;
 if(e.key==='Escape'){questPage('local');return true}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  questStep(e.key==='ArrowLeft'?-1:1);e.preventDefault();return true}
 return page!=='radar'&&(e.key==='ArrowDown'||e.key==='ArrowUp')
}
function questStart(){
 questReady=true;
 document.addEventListener('click',function(e){
  var b=e.target.closest('button');if(retired)return;
  if(b&&b.dataset.page)questPage(b.dataset.page);
  else if(b&&b.dataset.town!=null){
   var t=towns[+b.dataset.town];go({name:t[0],lat:t[1],lon:t[2],country:'US'},true)
  }else if(b&&b.hasAttribute('data-locate'))openSetup();
  if(drawerOpen&&b&&b!==$('qmore'))setDrawer(false)
 });
 installDrawer();
 $('qloc').onclick=openSetup;$('qtick').onclick=openTicker;$('qfull').onclick=function(){$('full').click()};
 $('qplus').onclick=function(){setZoom(zoom+1)};$('qminus').onclick=function(){setZoom(zoom-1)};
 $('qtemps').onclick=function(){questTemps=!questTemps;if(questTemps&&!countyOn){countyOn=true;loadCountyTemps()}drawCities();questDraw()};
 $('qscrub').oninput=function(){player.scrubQuest(+this.value/1000);questDraw()};
 $('qplay').onclick=function(){player.pauseQuest(!player.isPaused());questDraw()};
 questSwipe();
 questPage(params.get('view')||'local');setInterval(questDraw,1000)
}
function pinData(){
 if(pinMetric===metric&&Date.now()-pinAt<CITY_MS)return;
 pinAt=Date.now();pinMetric=metric;pins=[];
 var id=++pinSeq;
 function list(k){return towns.map(function(t){return t[k]}).join(',')}
 getJSON('https://api.open-meteo.com/v1/forecast?latitude='+list(1)+'&longitude='+list(2)+units()+'&current=temperature_2m,weather_code,is_day')
 .then(function(j){if(id===pinSeq)pins=j.map(function(x){return x.current})})
 .catch(function(){if(id===pinSeq){pins=null;pinAt=Date.now()-CITY_MS+MIN}})
}
function historyQ(){
 var at=Date.now()/1000-365*86400,d=[fmt(at,{year:'numeric'}),fmt(at,{month:'2-digit'}),fmt(at,{day:'2-digit'})].join('-'),key=epoch+'-'+metric+'-'+d;
 if(key===pastKey)return;
 pastKey=key;past='Loading historical estimates…';
 getJSON('https://archive-api.open-meteo.com/v1/archive?latitude='+place.lat+'&longitude='+place.lon+'&start_date='+d+'&end_date='+d+units()+'&timezone=auto&daily=temperature_2m_max,temperature_2m_min,weather_code')
 .then(function(j){if(key!==pastKey)return;var a=j.daily;past=d+' · '+describe(a.weather_code[0],true)+' · High '+deg(a.temperature_2m_max[0])+' / Low '+deg(a.temperature_2m_min[0])})
 .catch(function(){if(key===pastKey){past='Historical data unavailable';setTimeout(function(){if(key===pastKey)pastKey=''},5*MIN)}})
}
function questDraw(){
 if(retired)return;
 var now=Date.now(),list=liveAlerts(),alert=$('qalert'),content=$('qcontent');
 alert.hidden=page==='tv'||page==='storm'||!list.length;
 alert.textContent=list.length?list[0].event+' · '+place.name+' · Details →':'';
 document.body.classList.toggle('qwarn',!alert.hidden);
 $('qclock').textContent=hm(now/1000);
 $('qgallery').hidden=page!=='scenes';$('qcontent').hidden=page==='scenes';
 if(page==='tv'||page==='radar')sky.update(null,{},now);
 if(page==='tv')return;
 $('qplay').textContent=player.isPaused()?'Play':'Pause';$('qtemps').textContent=questTemps?'Hide °':'Show °';
 if(page==='radar'){
  $('qcontrols').setAttribute('data-name',place?place.name:'');
  $('qscrub').disabled=!player.canScrub();return
 }
 var c=wx&&wx.current,unit=metric?'C':'F',name=safeQ(place&&place.name),html='',ds=c?days():[],d=ds.filter(function(x){return isToday(x.t+43200)})[0]||{};
 var error=wxFail?'Forecast unavailable · Retrying…':'Loading forecast…';
 var source=c?((wxFail||now-wxAt>10*MIN?'Update delayed · ':'')+(wx.source||'Open-Meteo')+' · Retrieved '+hm(wxAt/1000)):error;
 sky.update(c,d,now);
 if(page==='scenes')return;
 var location='<button data-locate class="qname">⌖ '+(name||'Location')+' ▾</button>';
 var status=!place||!inUS(place)?'US alerts only':alertState==='failed'?'Alert feed unavailable':alertState==='none'?'Checking alerts…':list.length?list.length+(list.length===1?' active alert':' active alerts'):'No active alerts';
 if(page==='usa'){
  pinData();
  html='<div id="qmap">'+towns.map(function(t,i){
   var v=pins&&pins[i];return '<button data-town="'+i+'" style="left:'+t[3]+'%;top:'+t[4]+'%">'+(v?icon(v.weather_code,v.is_day):'')+'<span>'+t[0]+'<b>'+(v?deg(v.temperature_2m):'')+'</b></span></button>'
  }).join('')+'</div><div id="qfoot">'+location+'<small>'+(pins===null?'Temperatures unavailable':pins.length?'Open-Meteo · °'+unit+' · '+hm(pinAt/1000):'Loading…')+'</small><button data-page="local">View local →</button></div>'
 }else if(page==='local'){
  html='<section id="qcard">'+location+(c?'<div class="qbig">'+icon(c.weather_code,c.is_day)+deg(c.temperature_2m)+unit+'</div><h2>'+describe(c.weather_code,c.is_day)+'</h2>'+
   (c.apparent_temperature!=null?'<p>Feels like '+deg(c.apparent_temperature)+'</p>':'')+
   '<p><em>High</em> '+deg(d.hi)+'　<em>Low</em> '+deg(d.lo)+'</p><p>Wind '+(c.wind_direction_10m!=null?compass(c.wind_direction_10m):'')+' '+(c.wind_speed_10m!=null?speed(c.wind_speed_10m):'–')+'</p>':'')+
   '<small>'+source+'</small><button data-page="storm">'+status+' →</button></section>'+
   '<div id="qhours">'+(c?futureHours().slice(0,12).map(function(h,i){
    return '<div>'+icon(i?h.code:c.weather_code,i?h.day:c.is_day)+'<span>'+(i?fmt(h.t,{hour:'numeric'}):'Now')+'<b>'+deg(i?h.temp:c.temperature_2m)+'</b></span></div>'
   }).join(''):'')+'</div><button id="qextended" data-page="days">Forecast →</button>'
 }else{
  html='<article>'+location+'<h2>'+({days:'Extended forecast',storm:'Storm center',history:'Almanac'})[page]+'</h2>';
  if(page==='days')html+='<p>'+source+' · High / Low · Precipitation chance</p><div id="qdays">'+ds.map(function(x){
   return '<div><span>'+fmt(x.t+43200,{weekday:'short',day:'numeric',month:'short'})+'</span>'+icon(x.code,true)+'<b>'+deg(x.hi)+' / '+deg(x.lo)+'</b><span>'+describe(x.code,true)+' · '+pct(x.rain)+'</span></div>'
  }).join('')+'</div>';
  if(page==='storm')html+='<p>National Weather Service · '+status+'</p>'+list.map(function(a){
   return '<h3>'+safeQ(a.event)+' · '+until(a)+'</h3><p>'+safeQ(a.headline)+'</p><p>'+flowQ(a.instruction)+'</p><p>'+flowQ(a.description)+'</p>'
  }).join('')+'<p>Keep a second source for severe weather warnings.</p><button data-page="radar">Open radar →</button>';
  if(page==='history'){if(place)historyQ();html+='<p>'+source+'</p><h3>Today</h3><p>Sunrise '+(d.rise?hm(d.rise):'–')+' · Sunset '+(d.set?hm(d.set):'–')+'</p><p>Humidity '+pct(c&&c.relative_humidity_2m)+' · Dew point '+deg(c&&c.dew_point_2m)+'</p><h3>365 days ago</h3><p>'+past+'</p><small>Open-Meteo historical estimates</small>'}
  html+='</article>'
 }
 if(html!==lastMarkup&&Date.now()-touchAt>5000){
  var x=$('qhours')?$('qhours').scrollLeft:0,y=content.scrollTop;
  lastMarkup=html;content.innerHTML=html;content.scrollTop=y;if($('qhours'))$('qhours').scrollLeft=x
 }
}
