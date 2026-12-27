/* Smooth radar. Tiles are turned back into radar strength, storm motion is measured between scans,
   and a small WebGL shader slides each storm along its track so the map flows instead of flipping. */
var RadarPlayer=(function(){
'use strict';
/* Everything in here also runs inside a worker, so it must not use anything from outside. */
function workerCode(post){
 var COLORS={},memo={},grids={},NX=32,NY=18,GW=240;
 var PAL='00000085718f85728f86738d87758b87768b887789897987897a878a7b858b7d848b7e848c7f828d81808d82808e837e8f847c8f857c90877b918879918979928b77938d759691539894579b975b9d9a60a09d64a3a068a5a36da8a671aaa976adac7ab0af7eb2b283b7b88cbabb90bdbe94bfc199c2c49dc4c7a2c7caa6cacdaaccd0afd2d4b4cfd2b4c9ccb4c6c9b4c3c7b4c0c4b4bdc1b4b9beb4b6bbb4b3b9b4b0b6b4adb3b4aab0b4a4abb4a0a8b49da5b49aa2b497a0b4949db4919ab4949bb59098b48c95b38892b2808cb07c89af7886ae7483ac7080ab6c7daa6779a96376a85f73a75b70a6576da44f67a24b64a14761a0435e9f415b9e4361a24568a6486faa4a76ae4d7db24f84b6518bbb5699c3599fc75ba6cb5eadcf60b4d462bbd865c2dc67c9e06ad0e46fd6e868d6d759d6b352d6a24bd69043d67e3cd66d35d65b11d51811d11710cd1710c81610c4160fbc150fb7140eb3140eaf130eab130da6120da2120d9e110c99110c95100c91100b880f0b840e0a800e0a7c0d0a770d09730c096f0c096b0b08660b08620a095e09327308467d085b88076f9207849d0698a806adb205c1bd05d6c704ead204ffe200ffd800ffd300ffce00ffc900ffc400ffc000ffbb00ffb600ffb100ffac00ffa700ffa200ff9900ff9400ff8f00ff8a00ff8500ff8000ff0000f80000f10000ea0000e30000d50000cd0000c60000bf0000b80000b10000aa0000a300009b00009400008d00007f0000780000710000fffffffff5ffffeaffffdfffffd4ffffc9ffffbeffffb3ffff9dffff92ffff75fffc6bfdf960faf656f7f34bf4f040f1ed36efea2bece720e9e10be3b200ffac00fca400f79b00f49300ef8800ea8300e87900e27200dd6900db05ecf005ebf005eaf005dde005dce005dbe005cdd005ccd004bdc004bcc004bbc004aeb004adb0049ea0049da0049ca0038e90038d90038c90037e80037d80036f70036e70036d70025f60025e60024f50024e50024d50023f40023e40023d40013030012f30012020011f20011e203a67b53a66b53a65b53a64b53a63b53a62b5';
 for(var i=1;i<256;i++)COLORS[parseInt(PAL.substr(i*6,6),16)]=-32+i*.5;
 var BLUE=[[0x88,0xdd,0xee,15],[0,0x99,0xcc,24],[0,0x55,0x88,33],[255,0xee,0,37],[255,0xaa,0,43],[255,0x44,0,49],[0xc1,0,0,55],[255,0xaa,255,62]];
 function near(r,g,b,kind){
  var best=0,bd=1e9,k,d;
  if(kind==='n0q')for(k in COLORS){var c=+k;d=Math.pow((c>>16)-r,2)+Math.pow((c>>8&255)-g,2)+Math.pow((c&255)-b,2);if(d<bd){bd=d;best=COLORS[k]}}
  else for(var i=0;i<BLUE.length-1;i++)for(var t=0;t<1;t+=.1){var p=BLUE[i],q=BLUE[i+1];d=0;for(var j=0;j<3;j++)d+=Math.pow(p[j]+(q[j]-p[j])*t-[r,g,b][j],2);if(d<bd){bd=d;best=p[3]+(q[3]-p[3])*t}}
  return best}
 function strength(r,g,b,a,kind){
  if(a<20)return 0;var z;
  if(kind!=='n0q'&&a<250)z=a/255*18;
  else{var k=r*65536+g*256+b,m=kind+k;if(kind==='n0q'&&COLORS[k]!==undefined)z=COLORS[k];else{if(memo[m]===undefined)memo[m]=near(r,g,b,kind);z=memo[m]}}
  return z<=0?0:Math.min(255,1+z*3.4)}
 function field(m){
  var px=new Uint8ClampedArray(m.buf),W=m.W,H=m.H,n=W*H,v=new Uint8Array(n),i,x,y,last=-1,lv=0,u=new Uint32Array(m.buf);
  for(i=0;i<n;i++){if(u[i]!==last){last=u[i];lv=strength(px[i*4],px[i*4+1],px[i*4+2],px[i*4+3],m.kind)}v[i]=lv}
  if(m.clean){var c=new Uint8Array(v);for(y=1;y<H-1;y++)for(x=1;x<W-1;x++){i=y*W+x;if(v[i]){var k=0;for(var q=-1;q<2;q++)for(var p=-1;p<2;p++)if(v[i+q*W+p]>18)k++;if(k<4)c[i]=0}}v=c}
  for(var pass=0;pass<m.blur;pass++){
   var a=new Uint8Array(n);
   for(y=0;y<H;y++)for(x=0;x<W;x++){i=y*W+x;a[i]=(v[x?i-1:i]+2*v[i]+v[x<W-1?i+1:i]+2)>>2}
   for(y=0;y<H;y++)for(x=0;x<W;x++){i=y*W+x;v[i]=(a[y?i-W:i]+2*a[i]+a[y<H-1?i+W:i]+2)>>2}}
  /* small copies at three sizes for motion tracking */
  var gh=Math.max(8,Math.round(GW*m.h/m.w)),sum=new Float32Array(GW*gh),cnt=new Float32Array(GW*gh),levels=[];
  var sx=GW*m.f/m.w,sy=gh*m.f/m.h;
  if(sx<=1){for(y=0;y<H;y++){var gy=Math.min(gh-1,(y*sy)|0);for(x=0;x<W;x++){var g=gy*GW+Math.min(GW-1,(x*sx)|0);sum[g]+=v[y*W+x];cnt[g]++}}for(i=0;i<sum.length;i++)if(cnt[i])sum[i]/=cnt[i]}
  else for(y=0;y<gh;y++)for(x=0;x<GW;x++)sum[y*GW+x]=v[Math.min(H-1,(y/sy)|0)*W+Math.min(W-1,(x/sx)|0)];
  levels.push({w:GW,h:gh,d:sum});
  for(var l=0;l<2;l++){var s=levels[l],o={w:s.w>>1,h:s.h>>1};o.d=new Float32Array(o.w*o.h);for(y=0;y<o.h;y++)for(x=0;x<o.w;x++){i=2*y*s.w+2*x;o.d[y*o.w+x]=(s.d[i]+s.d[i+1]+s.d[i+s.w]+s.d[i+s.w+1])/4}levels.push(o)}
  grids[m.id]=levels;post({type:'field',id:m.id,W:W,H:H,val:v.buffer},[v.buffer])}
 function diff(A,B,cx,cy,r,dx,dy,step){
  var s=0,n=0;for(var y=Math.max(0,cy-r,-dy);y<=Math.min(A.h-1,cy+r,A.h-1-dy);y+=step)for(var x=Math.max(0,cx-r,-dx);x<=Math.min(A.w-1,cx+r,A.w-1-dx);x+=step){s+=Math.abs(A.d[y*A.w+x]-B.d[(y+dy)*A.w+x+dx]);n++}
  return n<(r*r/step/step)?1e9:s/n}
 function flow(m){
  var P=grids[m.a],Q=grids[m.b],N=NX*NY,out=new Uint8Array(N*4),i,x,y,L,scale=0;
  if(P&&Q){
   var A=P[2],B=Q[2],R=Math.max(1,Math.min(9,Math.ceil(m.reach*A.w))),best=1e9,gx=0,gy=0,mid=[A.w>>1,A.h>>1];
   for(y=-R;y<=R;y++)for(x=-R;x<=R;x++){var e=diff(A,B,mid[0],mid[1],A.w,x,y,1);if(e>=1e9)continue;e+=.01*Math.sqrt(x*x+y*y);if(e<best){best=e;gx=x;gy=y}}
   var u=new Float32Array(N).fill(gx),v=new Float32Array(N).fill(gy),w=new Float32Array(N);
   for(L=2;L>=0;L--){
    A=P[L];B=Q[L];var rad=[9,7,5][L],reach=L===2?2:1;
    for(i=0;i<N;i++){
     var cx=Math.round((i%NX+.5)/NX*A.w-.5),cy=Math.round((((i/NX)|0)+.5)/NY*A.h-.5),bu=Math.round(u[i]),bv=Math.round(v[i]),en=0,k=0,px=u[i],py=v[i];
     for(y=Math.max(0,cy-rad);y<=Math.min(A.h-1,cy+rad);y+=2)for(x=Math.max(0,cx-rad);x<=Math.min(A.w-1,cx+rad);x+=2){en+=A.d[y*A.w+x]+B.d[y*A.w+x];k++}
     en/=k||1;w[i]=en/(en+12)+.002;if(en<1)continue;
     var bc=1e9,bx=bu,by=bv,C={};
     for(y=-reach;y<=reach;y++)for(x=-reach;x<=reach;x++){var c=diff(A,B,cx,cy,rad,bu+x,bv+y,L===0?2:1);C[x+','+y]=c;c+=en*.02*(Math.abs(bu+x-px)+Math.abs(bv+y-py));if(c<bc){bc=c;bx=bu+x;by=bv+y}}
     u[i]=bx;v[i]=by;
     if(L===0){var f=function(a,b,c){var q=a-2*b+c;return a<1e9&&c<1e9&&q>0?Math.max(-.5,Math.min(.5,(a-c)/(2*q))):0},c0=C[(bx-bu)+','+(by-bv)],l=C[(bx-bu-1)+','+(by-bv)],r=C[(bx-bu+1)+','+(by-bv)],t=C[(bx-bu)+','+(by-bv-1)],o=C[(bx-bu)+','+(by-bv+1)];
      if(l!==undefined&&r!==undefined)u[i]+=f(l,c0,r);if(t!==undefined&&o!==undefined)v[i]+=f(t,c0,o)}}
    /* neighbours agree on the motion; empty sky borrows it from nearby storms */
    for(var pass=0;pass<(L===0?6:3);pass++){var nu=new Float32Array(N),nv=new Float32Array(N),nw=new Float32Array(N);
     for(i=0;i<N;i++){var X=i%NX,Y=(i/NX)|0,su=0,sv=0,sw=0;for(var q=-1;q<2;q++)for(var p=-1;p<2;p++){if(X+p<0||X+p>=NX||Y+q<0||Y+q>=NY)continue;var j=i+q*NX+p,g=w[j]*(p||q?1:2);su+=u[j]*g;sv+=v[j]*g;sw+=g}nu[i]=su/sw;nv[i]=sv/sw;nw[i]=Math.max(w[i],sw/10*.7)}
     u=nu;v=nv;w=nw}
    if(L)for(i=0;i<N;i++){u[i]*=2;v[i]*=2}}
   for(i=0;i<N;i++){u[i]/=P[0].w;v[i]/=P[0].h;scale=Math.max(scale,Math.abs(u[i]),Math.abs(v[i]))}
   if(scale)for(i=0;i<N;i++){out[i*4]=Math.round(128+u[i]/scale*127);out[i*4+1]=Math.round(128+v[i]/scale*127);out[i*4+3]=255}}
  post({type:'flow',key:m.key,scale:scale,mean:[gx/60||0,gy/34||0],nx:NX,ny:NY,uv:out.buffer},[out.buffer])}
 return function(m){if(m.type==='field')field(m);else if(m.type==='flow')flow(m);else if(m.type==='drop')delete grids[m.id]}}

/* strength (dBZ), red, green, blue, opacity */
var RAMP=[[3,70,105,165,0],[9,78,125,185,.5],[15,92,175,215,.72],[20,70,205,150,.8],[25,30,190,45,.86],[31,12,145,22,.9],[37,30,115,12,.92],[40,235,212,20,.94],[46,255,170,0,.95],[51,240,70,0,.96],[55,205,0,0,.97],[60,150,0,20,.98],[65,255,130,250,1],[75,150,0,230,1]];
function paletteBytes(){
 var p=new Uint8Array(1024);
 for(var i=1;i<256;i++){var z=(i-1)/3.4,k=0;if(z<=RAMP[0][0])continue;while(k<RAMP.length-2&&RAMP[k+1][0]<z)k++;
  var a=RAMP[k],b=RAMP[k+1],t=Math.min(1,(z-a[0])/(b[0]-a[0])),o=a[4]+(b[4]-a[4])*t;
  for(var j=0;j<3;j++)p[i*4+j]=(a[j+1]+(b[j+1]-a[j+1])*t)*o;p[i*4+3]=255*o}
 return p}
var VS='attribute vec2 p;varying vec2 c;uniform float vh;void main(){c=vec2(p.x*.5+.5,(.5-p.y*.5)*vh);gl_Position=vec4(p,0.,1.);}';
var FS='precision highp float;varying vec2 c;uniform sampler2D A,B,F,P;uniform vec2 sa,sb,za,zb;uniform float t,m;'+
/* bicubic: four linear reads give round edges instead of squares */
'float cub(sampler2D s,vec2 uv,vec2 z){vec2 q=uv*z-.5,f=fract(q),i=q-f;vec2 f2=f*f,f3=f2*f;vec2 w0=(1.-3.*f+3.*f2-f3)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3;'+
'vec2 g0=w0+w1,g1=w2+w3,h0=(i-.5+w1/g0)/z,h1=(i+1.5+w3/g1)/z;'+
'return g0.y*(g0.x*texture2D(s,h0).r+g1.x*texture2D(s,vec2(h1.x,h0.y)).r)+g1.y*(g0.x*texture2D(s,vec2(h0.x,h1.y)).r+g1.x*texture2D(s,h1).r);}'+
'vec2 fl(vec2 q){return (texture2D(F,q).rg*255.-128.)/127.*m;}'+
'void main(){vec2 v=fl(c);v=fl(c-v*(t-.5));float a=cub(A,(c-v*t)*sa,za),b=cub(B,(c+v*(1.-t))*sb,zb);float x=mix(a,b,t);gl_FragColor=texture2D(P,vec2((x*255.+.5)/256.,.5));}';

function RadarPlayer(map,pane,onShow){
 var canvas=document.createElement('canvas'),gl=null,ctx=null,U={},tex={},quality=960,self=this;
 canvas.style.cssText='position:absolute;left:0;top:0;opacity:.9;pointer-events:none';map.getPane(pane).appendChild(canvas);
 /* The outgoing picture, kept on its own layer so one view melts into the next instead of blinking. */
 var ghost=document.createElement('canvas'),gctx=ghost.getContext('2d'),haunt=false,scale=1,drawn=null;
 ghost.style.cssText='position:absolute;left:0;top:0;opacity:0;pointer-events:none';map.getPane(pane).insertBefore(ghost,canvas);
 var pal=paletteBytes(),size={x:1,y:1},seen=1,frames=[],sets={past:[],future:[]},want={past:null,future:null},flows={},ids=0,pos=null,hold=0,fade=0,shownPair='',lastNewest=0,LIVE=10 /* seconds to rest on the live picture */;
 this.gradient='linear-gradient(90deg,'+RAMP.slice(1).map(function(r){return'rgb('+r.slice(1,4).join(',')+') '+Math.round((r[0]-9)/66*100)+'%'}).join(',')+')';

 /* ---- worker ---- */
 var send,byId={};
 function receive(d){
  if(d.type==='field'){var f=byId[d.id];if(f){f.val=new Uint8Array(d.val);f.W=d.W;f.H=d.H;f.ok=true;settle(f)}}
  else if(flows[d.key]){flows[d.key]={uv:new Uint8Array(d.uv),scale:d.scale,nx:d.nx,ny:d.ny};shownPair=''}}
 try{var w=new Worker(URL.createObjectURL(new Blob(['var h=('+workerCode.toString()+')(function(m,t){self.postMessage(m,t)});self.onmessage=function(e){h(e.data)}'],{type:'text/javascript'})));
  w.onmessage=function(e){receive(e.data)};send=function(m,t){w.postMessage(m,t||[])}}
 catch(e){var run=workerCode(function(m){setTimeout(function(){receive(m)},0)});send=function(m){setTimeout(function(){run(m)},0)}}

 /* ---- drawing ---- */
 function texture(unit,filter){var t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);[[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter]].forEach(function(p){gl.texParameteri(gl.TEXTURE_2D,p[0],p[1])});return t}
 function setup(){
  gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false})||null;
  if(!gl){ctx=canvas.getContext('2d');return}
  var pr=gl.createProgram();[[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]].forEach(function(s){var h=gl.createShader(s[0]);gl.shaderSource(h,s[1]);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())console.error(gl.getShaderInfoLog(h));gl.attachShader(pr,h)});
  gl.linkProgram(pr);gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  var l=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
  ['A','B','F','P','sa','sb','za','zb','t','m','vh'].forEach(function(n){U[n]=gl.getUniformLocation(pr,n)});
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  tex={A:texture(0,gl.LINEAR),B:texture(1,gl.LINEAR),F:texture(2,gl.LINEAR),P:texture(3,gl.LINEAR)};
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,1,0,gl.RGBA,gl.UNSIGNED_BYTE,pal);
  gl.uniform1i(U.A,0);gl.uniform1i(U.B,1);gl.uniform1i(U.F,2);gl.uniform1i(U.P,3);shownPair=''}
 canvas.addEventListener('webglcontextlost',function(e){e.preventDefault();gl=null;ctx=null});
 canvas.addEventListener('webglcontextrestored',setup);
 function upload(unit,f){gl.activeTexture(gl.TEXTURE0+unit);gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,f.W,f.H,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,f.val);
  gl.uniform2f(unit?U.sb:U.sa,size.x/(f.W*f.f),size.y/(f.H*f.f));gl.uniform2f(unit?U.zb:U.za,f.W,f.H)}
 function picture(f){if(!f.pic){var c=f.pic=document.createElement('canvas');c.width=f.W;c.height=f.H;var x=c.getContext('2d'),d=x.createImageData(f.W,f.H);for(var i=0;i<f.val.length;i++){var v=f.val[i]*4,a=pal[v+3];if(a){d.data[i*4]=pal[v]*255/a;d.data[i*4+1]=pal[v+1]*255/a;d.data[i*4+2]=pal[v+2]*255/a;d.data[i*4+3]=a}}x.putImageData(d,0,0)}return f.pic}
 function draw(a,b,t){
  if(!gl){if(!ctx)return;ctx.clearRect(0,0,canvas.width,canvas.height);var k=canvas.width/size.x;[[a,1-t],[b,t]].forEach(function(p){if(p[1]>0){ctx.globalAlpha=p[1];ctx.drawImage(picture(p[0]),0,0,p[0].W*p[0].f*k,p[0].H*p[0].f*k)}});frames.forEach(function(f){if(f!==a&&f!==b)f.pic=null});return}
  var key=a.id+'>'+b.id;
  if(key!==shownPair){shownPair=key;upload(0,a);upload(1,b);
   var fl=flows[pairKey(a,b)],on=fl&&fl.uv&&fl.scale;gl.activeTexture(gl.TEXTURE2);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,on?fl.nx:1,on?fl.ny:1,0,gl.RGBA,gl.UNSIGNED_BYTE,on?fl.uv:new Uint8Array([128,128,0,255]));gl.uniform1f(U.m,on?fl.scale*fl.share:0)}
  gl.uniform1f(U.t,t);gl.uniform1f(U.vh,seen/size.y);gl.drawArrays(gl.TRIANGLES,0,3)}

 function cross(){
  if(haunt&&fade<1||!drawn||(!gl&&!ctx))return;
  draw(drawn[0],drawn[1],drawn[2]);ghost.width=canvas.width;ghost.height=canvas.height;gctx.drawImage(canvas,0,0);
  ghost.style.width=canvas.style.width;ghost.style.height=canvas.style.height;scale=1;ghost.style.transform='none';place();haunt=true;fade=0;paint()}
 function place(){var p=map.containerPointToLayerPoint([0,0]);ghost.style.left=p.x+'px';ghost.style.top=p.y+'px'}
 function paint(){canvas.style.opacity=(.9*Math.min(1,fade/.65)).toFixed(2);ghost.style.opacity=haunt?(.9*Math.min(1,(1-fade)/.65)).toFixed(2):0;if(fade>=1&&haunt)drop()}
 function drop(){haunt=false;ghost.style.opacity=0;ghost.width=ghost.height=1}

 /* ---- motion between neighbouring frames ---- */
 function pairKey(a,b){return a.id+'>'+b.id}
 var shares={};
 function askFlows(){
  var live={},P=sets.past.filter(function(f){return f.ok});
  for(var i=0;i<frames.length-1;i++){
   var a=frames[i],b=frames[i+1],k=pairKey(a,b),from=a,to=b,gap=b.time-a.time;live[k]=1;
   if(flows[k])continue;
   if(!a.future&&b.future){if(P.length<2)continue;from=P[Math.max(0,P.length-4)];to=P[P.length-1]} /* carry the measured motion into the forecast */
   else if(gap<720){var lo=Math.max(0,i-1),hi=lo;while(hi<P.length-1&&P[hi].time-P[lo].time<900)hi++;while(lo>0&&P[hi].time-P[lo].time<900)lo--;from=P[lo];to=P[hi]}
   var span=to.time-from.time;if(span<=0)continue;
   flows[k]={};shares[k]=gap/span;
   send({type:'flow',key:k,a:from.id,b:to.id,reach:Math.min(.16,110*span/3600/self.kmWide)})}
  for(var j in flows)if(!live[j]){delete flows[j];delete shares[j]}}
 var receive0=receive;receive=function(d){receive0(d);if(d.type==='flow'&&flows[d.key])flows[d.key].share=shares[d.key]};

 /* ---- loading ---- */
 var queue=[],busy=0,scratch=document.createElement('canvas'),sctx=scratch.getContext('2d',{willReadFrequently:true});
 function pump(){while(busy<8&&queue.length){busy++;grab(queue.shift())}}
 function grab(job){
  var im=new Image(),done=false,timer;im.crossOrigin='anonymous';
  function end(good){if(done)return;done=true;clearTimeout(timer);busy--;
   if(!good&&!job.again&&!job.f.gone){job.again=1;queue.push(job)}else{job.im=good?im:null;if(--job.f.left===0)assemble(job.f)}pump()}
  if(job.f.gone){busy--;return pump()}
  im.onload=function(){end(true)};im.onerror=function(){end(false)};timer=setTimeout(function(){end(false);im.src=''},20000);im.src=job.url}
 function load(f){
  var b=map.getPixelBounds(),z=map.getZoom(),e=Math.min(f.max,z-f.coarser),ts=f.big?512:256,s=Math.pow(2,z-e),W=Math.ceil(size.x/s),H=Math.ceil(size.y/s),ox=b.min.x/s,oy=b.min.y/s,tz=f.big?e-1:e,n=Math.pow(2,tz);
  f.f=s;f.W=W;f.H=H;f.jobs=[];
  for(var y=Math.max(0,Math.floor(oy/ts));y<=Math.min(n-1,Math.floor((oy+H-1)/ts));y++)for(var x=Math.floor(ox/ts);x<=Math.floor((ox+W-1)/ts);x++)
   f.jobs.push({f:f,x:Math.round(x*ts-ox),y:Math.round(y*ts-oy),ts:ts,url:f.url.replace('{z}',tz).replace('{x}',(x%n+n)%n).replace('{y}',y)});
  f.left=f.jobs.length;
  /* Live scans go ahead of the long forecast. */
  if(f.future)queue=queue.concat(f.jobs);else{var i=0;while(i<queue.length&&!queue[i].f.future)i++;queue=queue.slice(0,i).concat(f.jobs,queue.slice(i))}pump()}
 function assemble(f){
  var good=f.jobs.filter(function(j){return j.im});
  if(f.gone||good.length<f.jobs.length/2){f.bad=true;f.jobs=null;return settle(f)}
  scratch.width=f.W;scratch.height=f.H;sctx.imageSmoothingEnabled=false;good.forEach(function(j){sctx.drawImage(j.im,j.x,j.y,j.ts,j.ts)});f.jobs=null;
  try{var d=sctx.getImageData(0,0,f.W,f.H).data.buffer}catch(e){f.bad=true;return settle(f)}
  send({type:'field',id:f.id,buf:d,W:f.W,H:f.H,f:f.f,w:size.x,h:size.y,kind:f.kind,clean:!f.future,blur:f.future?2:1},[d])}
 function discard(f){f.gone=true;delete byId[f.id];send({type:'drop',id:f.id})}
 function settle(f){
  if(f.gone)return;var kind=f.future?'future':'past',w=want[kind];
  if(!w)return;var open=w.list.filter(function(x){return !x.ok&&!x.bad}).length;
  join(kind,!open);
  if(!open){want[kind]=null;w.done(w.list.some(function(x){return x.ok}))}}
 function join(kind,complete){
  var w=want[kind],ok=w.list.filter(function(x){return x.ok});
  if(ok.length&&(complete||!sets[kind].length||w.fresh)){
   if(!complete)w.fresh=true;
   sets[kind].forEach(function(o){if(w.list.indexOf(o)<0)discard(o)});sets[kind]=ok}
  if(complete)w.list.forEach(function(x){if(x.bad)discard(x)});
  var newest=sets.past.length?sets.past[sets.past.length-1].time:0;
  frames=sets.past.concat(sets.future.filter(function(f){return f.time>Math.max(newest,Date.now()/1000)}));
  /* Start on the live picture, and go straight back to it whenever a newer scan arrives. */
  if(newest&&(pos===null||(!paused&&newest>lastNewest))){if(pos!==null)cross();pos=newest;hold=LIVE}
  lastNewest=newest;
  if(complete)askFlows()}
 /* kind: past or future. Frames already loaded are kept, so a refresh only fetches what is new. */
 this.load=function(kind,list,opt,done){
  if(want[kind])want[kind].list.forEach(function(f){if(!f.ok)discard(f)});
  var items=list.map(function(l){
   var kept=sets[kind].filter(function(o){return o.url===l.url})[0];if(kept)return kept;
   var f={id:++ids,url:l.url,time:l.time,future:kind==='future',kind:opt.kind,max:opt.max,big:opt.big,coarser:opt.coarser+(kind==='past'&&size.x>1300?1:0)};byId[f.id]=f;return f});
  want[kind]={list:items,done:done};
  var fresh=items.filter(function(f){return !f.ok});if(!fresh.length)return settle(items[0]);
  (kind==='past'?fresh.slice().reverse():fresh).forEach(load)};
 this.has=function(kind){return sets[kind].length>0};
 this.clear=function(){queue=[];['past','future'].forEach(function(k){sets[k].concat(want[k]?want[k].list:[]).forEach(discard);sets[k]=[];want[k]=null});frames=[];flows={};shares={};pos=null;drawn=null;shownPair='';
  if(gl){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}else if(ctx)ctx.clearRect(0,0,canvas.width,canvas.height)};
 /* Zooming: keep the current picture up, stretched around a point, until the new one has loaded. */
 this.zoomed=function(by,x,y){
  cross();if(!haunt)return;fade=0;scale*=by;ghost.style.transformOrigin=x+'px '+y+'px';ghost.style.transform='scale('+scale+')';paint()};
 this.drop=function(){if(haunt)drop()};
 this.canScrub=function(){return !!sets.pastReady&&sets.past.length>1};
 this.isReady=function(){return !!sets.pastReady&&!want.past&&!want.future&&sets.past.length>0};
 this.state=function(){return{pos:pos,hold:hold}};
 this.adopt=function(s){if(s.pos!==null&&frames.length&&s.pos>=frames[0].time&&s.pos<=frames[frames.length-1].time){pos=s.pos;hold=s.hold;fade=1;paint()}};
 this.stop=function(){stopped=true;this.clear();drop();var x=gl&&gl.getExtension('WEBGL_lose_context');if(x)x.loseContext();if(w)w.terminate()};
 /* bottom: where the forecast strip starts. The canvas stops there because browsers can clip it wrongly behind solid boxes. */
 this.resize=function(bottom){
  if(bottom)this.bottom=bottom;
  var s=map.getSize(),w=Math.min(quality,s.x);size={x:Math.max(1,s.x),y:Math.max(1,s.y)};seen=Math.min(size.y,Math.ceil(this.bottom||size.y));canvas.width=Math.max(1,Math.round(w));canvas.height=Math.max(1,Math.round(w*seen/size.x));
  canvas.style.width=size.x+'px';canvas.style.height=seen+'px';L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([0,0]));place();
  this.kmWide=size.x*156.543*Math.cos(map.getCenter().lat*Math.PI/180)/Math.pow(2,map.getZoom());if(gl)gl.viewport(0,0,canvas.width,canvas.height);shownPair=''};

 /* ---- playback: seconds of weather shown per second of screen time ---- */
 function rate(t,newest){return t<newest?450:t<newest+18*3600?3600:7200}
 function span(){ /* seconds of playback for the progress bar */
  var a=frames[0].time,z=frames[frames.length-1].time,n=sets.past.length?sets.past[sets.past.length-1].time:a,s=(n-a)/450,m=Math.min(z,n+64800);
  var at=function(t){return t<=n?(t-a)/450:t<=m?s+(t-n)/3600:s+(m-n)/3600+(t-m)/7200};return{now:at(n)/(at(z)||1),pos:at(pos)/(at(z)||1)}}
 var lastT=0,slow=0,stopped=false;
 var paused=false;
 this.scrubQuest=function(f){
  if(!frames.length||!sets.past.length)return;
  var a=frames[0].time,z=frames[frames.length-1].time,n=sets.past[sets.past.length-1].time;
  var m=Math.min(z,n+64800),past=(n-a)/450,mid=(m-n)/3600;
  var t=f*(past+mid+(z-m)/7200);
  pos=t<=past?a+t*450:t<=past+mid?n+(t-past)*3600:m+(t-past-mid)*7200;
  hold=0;paused=true
 };
 this.pauseQuest=function(value){paused=value};
 this.isPaused=function(){return paused};
 function loop(ts){
  if(stopped)return;requestAnimationFrame(loop);
  if(ts-lastT<30)return;var real=ts-lastT,dt=Math.min(.12,real/1000);lastT=ts;
  var view=document.body.dataset.quest;if(view&&view!=='tv'&&view!=='radar')return; /* covered by a pixel screen */
  if(!frames.length||pos===null||(!gl&&!ctx))return;
  /* On a weak TV, draw fewer pixels rather than stutter. */
  slow=real>75&&real<1000?slow+1:Math.max(0,slow-1);if(slow>45&&quality>420){quality=Math.round(quality*.7);slow=0;self.resize()}
  var first=frames[0].time,last=frames[frames.length-1].time,newest=sets.past.length?sets.past[sets.past.length-1].time:first;
  if(pos<first)pos=first;
  if(!paused&&want.past&&!sets.pastReady){pos=newest}
  else if(paused){}
  else if(hold>0)hold-=dt;
  else if(pos>=last){cross();pos=first;hold=.6}
  else{var was=pos;pos=Math.min(last,pos+rate(pos,newest)*dt);if(was<newest&&pos>=newest){pos=newest;hold=LIVE}else if(pos>=last)hold=2}
  if(fade<1){fade=Math.min(1,fade+dt/1.1);paint()}
  var i=0;while(i<frames.length-2&&frames[i+1].time<=pos)i++;
  var a=frames[i],b=frames[i+1]||a;drawn=[a,b,b===a?0:Math.max(0,Math.min(1,(pos-a.time)/(b.time-a.time)))];draw(drawn[0],drawn[1],drawn[2]);
  var s=span();onShow({time:pos,future:pos>newest+1,latest:Math.abs(pos-newest)<1,newest:newest,now:s.now,pos:s.pos})}
 this.ready=function(){sets.pastReady=true};this.unready=function(){sets.pastReady=false};
 this.debug=function(){return{frames:frames.length,gl:!!gl,quality:quality,pos:pos,size:size,flows:Object.keys(flows).map(function(k){var f=flows[k];return +((f.scale||0)*(f.share||0)*1000).toFixed(1)}),sizes:frames.map(function(f){return f.W+'x'+f.H})[0]}};
 this.seek=function(t){pos=t;hold=1e9};
 setup();requestAnimationFrame(loop)}
return RadarPlayer})();
