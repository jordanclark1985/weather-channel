/* Pixel effects above the river and below all forecast text. The scene gallery
   is isolated from weather, alerts, the stored location and radar state. */
var sky=(function(){
 var canvas=$('qparticles'),g=canvas.getContext('2d'),back=$('qscene');
 var reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 var frame=0,last=0,time=0,state=null,W=0,H=0,key='';
 var demos=[['Sunshine',0],['Passing clouds',2],['Overcast',3],['Drizzle',51],['Heavy rain',65],
  ['Thunderstorm',95],['Snow',73],['Heavy snow',75],['Fog',45],['Freezing rain',67],['Hail',99],['Clear night',0],['Sunset',1],['Wind',2]];
 var select=$('qsample');
 demos.forEach(function(x,i){select.add(new Option(x[0],i))});
 select.onchange=function(){questDraw()};
 var seeds=[];
 for(var i=0;i<1200;i++)seeds.push([Math.random(),Math.random(),Math.random(),Math.random()]);
 function mod(n,m){return (n%m+m)%m}
 function box(x,y,w,h,color,a){
  g.globalAlpha=a;g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),w,h)
 }
 function glow(x,y,r,color,a){
  var light=g.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,color);light.addColorStop(1,'transparent');
  box(x-r,y-r,r*2,r*2,light,a)
 }
 function orb(x,y,r,color,a){
  for(var i=-r;i<=r;i++){var w=Math.round(Math.sqrt(r*r-i*i));box(x-w,y+i,2*w+1,1,color,a)}
 }
 function firmament(t,s){
  var x=W*(W<H ? .82 : .535),y=Math.max(16,H*.12),r=Math.max(8,Math.round(Math.min(W,H)*.043)),i;
  if(s.clear&&!s.dusk){
   glow(x,y,r*5,s.day?'#fff17a':'#87abff',.68+.08*Math.sin(t));
   if(s.day){
    for(i=0;i<12;i++){
     var angle=i*Math.PI/6+t*.055;
     for(var j=r+4;j<r+9;j++)box(x+Math.cos(angle)*j,y+Math.sin(angle)*j,2,2,'#ffed82',.84)
    }
    orb(x,y,r,'#ffce39',1);orb(x,y-1,r-2,'#fffcaf',1)
   }else{
    orb(x,y,r,'#fff6ce',1);orb(x+r*.48,y-r*.35,r-1,'#14224a',1);
    for(i=0;i<70;i++){var a=seeds[i];box(W*a[0],H*.17*a[1],1,1,'#fff',.5+.48*Math.sin(t*2+i))}
   }
  }
  if(s.code===1||s.code===2||s.code===3||s.storm){
   var n=s.code===1?2:s.code===2?5:7;
   for(i=0;i<n;i++){
    var u=seeds[i],cx=mod(u[0]*(W+160)+t*s.drift*(.35+u[2]),W+160)-80,cy=H*(.035+.13*u[1]);
    var pale=s.clear&&s.day;
    for(var k=0;k<7;k++){
     var z=seeds[i*10+k],q=Math.round(4+z[1]*12);
     var left=cx+k*8;
     box(left,cy-q+4,16,q-1,pale?'#c2ddff':'#445477',.28);
     box(left+2,cy-q+2,12,q-2,pale?'#fffaf1':'#8897b1',.46);
     box(left+4,cy-q,8,2,pale?'#fffaf1':'#8897b1',.52)
    }
   }
  }
 }
 function water(t,s){
  for(var i=0;i<82;i++){
   var a=seeds[i],x=W*(.46+a[0]*.53),y=H*(.655+.185*a[1]),phase=mod(a[2]+t*(.36+a[3]),1);
   if(s.rain||s.ice||s.hail){
    var r=1+Math.round(phase*5);
    box(x-r,y,r*2,1,'#a6dafa',.68*(1-phase));box(x-r+1,y+2,r*2-1,1,'#c0ddff',.4*(1-phase))
   }else if(s.clear||s.dusk){
    var v=Math.pow(Math.max(0,Math.sin(phase*6.28)),6);
    box(x+phase*4,y,2+Math.round(a[3]*6),1,s.day?'#fffbd4':'#adcaff',v*.88);
    if(a[3]>.8)box(x+phase*4+3,y-2,1,5,'#fffada',v*.8)
   }
  }
 }
 function precipitation(t,s){
  var amount=Math.min(1150,Math.floor((W*H/520+145)*s.power));
  for(var i=0;i<amount;i++){
   var a=seeds[i],depth=.38+.75*a[2],snow=s.snow,hail=s.hail&&i%3===0;
   var speed=(snow?31:s.ice?135:s.drizzle?104:238)*depth;
   var x=mod(a[0]*W+t*s.drift*depth*(snow?1:2)+(snow?Math.sin(i+t*1.6)*6:0),W);
   var y=mod(a[1]*(H+22)+t*speed,H+22)-10;
   if(snow||hail){
    var r=a[2]>.8?3:a[2]>.44?2:1;
    box(x,y,r,r,hail?'#b1e6ff':'#fff',.5+a[2]*.49);
    if(r===3&&!hail){box(x+1,y-1,1,5,'white',.83);box(x-1,y+1,5,1,'white',.83)}
   }else{
    var l=Math.ceil(depth*(s.drizzle?3:s.ice?5:10));
    g.globalAlpha=.24+.46*a[2];g.strokeStyle=s.ice?'#b7faff':'#b7dfff';g.lineWidth=1;
    g.beginPath();g.moveTo(x,y);g.lineTo(x-l*s.drift*depth*2/speed,y-l);g.stroke();
    if(s.ice)box(x,y,2,2,'white',.8)
   }
  }
 }
 function atmosphere(t,s){
  if(s.fog){
   box(0,0,W,H,'#d1e1ee',.32);
   for(var i=0;i<19;i++){
    var a=seeds[i],x=mod(a[0]*(W+320)+t*s.drift*.55,W+320)-160;
    g.save();g.translate(x,H*(.16+a[1]*.7));g.scale(1,.29);
    glow(0,0,150,'#dae8f2',.58);g.restore()
   }
  }
  if(s.storm){
   var phase=mod(t+.5,11);
   if(phase<1.35){
    var ox=W*.59,opacity=Math.sin(phase/1.35*Math.PI);
    glow(ox,H*.13,H*.44,'#bac7ff',opacity*.72);
    g.globalAlpha=opacity;g.strokeStyle='#eef1ff';g.lineWidth=1.6;g.beginPath();g.moveTo(ox,0);
    for(var k=1;k<=9;k++)g.lineTo(ox-k*2+(k%2)*9,H*.025*k);
    g.stroke()
   }
  }
  if(s.wind>24&&!s.rain&&!s.snow){
   for(var j=0;j<20;j++){
    var b=seeds[j];box(mod(b[0]*W+t*s.drift*3,W),b[1]*H+Math.sin(t*2+j)*5,8+Math.round(15*b[2]),1,'#edfafc',.42)
   }
  }
 }
 function paint(){
  g.clearRect(0,0,W,H);
  if(!state)return;
  firmament(time,state);water(time,state);
  if(state.wet)precipitation(time,state);
  atmosphere(time,state)
 }
 function loop(now){
  frame=0;if(retired||document.hidden||reduced.matches||!state||!shown)return;
  if(now-last>=40){time+=Math.min(.09,(now-last)/1000);last=now;paint()}
  frame=requestAnimationFrame(loop)
 }
 function update(c,d,now){
  var demo=page==='scenes',idx=+select.value;
  if(demo)c={weather_code:demos[idx][1],is_day:idx!==11,wind_speed_10m:idx===13?42:13,wind_direction_10m:265};
  var active=(page==='local'||demo)&&c&&c.weather_code!=null&&(demo||now-wxAt<20*MIN);
  if(!active){
   if(!key)return;
   if(frame)cancelAnimationFrame(frame);
   frame=0;key='';state=null;back.className='';g.clearRect(0,0,W,H);return
  }
  var code=c.weather_code,day=!!c.is_day,kind=wetKind(code),snow=kind==='Snow',fog=code===45||code===48;
  var wind=Math.min(85,(c.wind_speed_10m||0)*(demo||!metric?1:1/1.609344));
  var dusk=demo?idx===12:day&&d.set&&Math.abs(d.set-now/1000)<2700;
  var winter=snow||(!demo&&hourNow('snow_depth')>0);
  var clear=code<=2,storm=code>=95;
  var art=winter?'winter':!clear?'cloud':!day?'night':dusk?'sunset':'day';
  var w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  var next=[art,code,day,dusk,wind,c.wind_direction_10m,w,h,reduced.matches].join('/');
  if(next!==key){
   key=next;time=0;
   back.className=art+(!day&&art!=='night'?' dim':'')+(fog?' mist':'');
   W=canvas.width=Math.round(w/Math.max(1.35,w/680,h/540));
   H=canvas.height=Math.round(W*h/w);
   var dir=-Math.sin((c.wind_direction_10m||0)*Math.PI/180);
   state={code:code,day:day,dusk:dusk,clear:clear,storm:storm,fog:fog,snow:snow,
    wet:!!kind,ice:kind==='Ice or sleet',hail:code===96||code===99,rain:kind==='Rain'||storm,drizzle:code>=51&&code<=57,
    wind:wind,drift:(dir<0?-1:1)*(2+wind*(.25+Math.abs(dir)*1.25)),
    power:[51,56,61,66,71,77,80,85].indexOf(code)>=0 ? .55:[55,57,65,67,75,82,86,99].indexOf(code)>=0?2.2:1.18};
   paint()
  }
  if(!frame&&!document.hidden&&!reduced.matches&&shown)frame=requestAnimationFrame(loop)
 }
 return {update:update}
})();
