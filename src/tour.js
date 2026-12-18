'use strict';
const $=id=>document.getElementById(id), canvas=$('view'),T=THREE,PI=Math.PI,tau=PI*2,V=T.Vector3;
const clamp=(x,l=0,h=1)=>Math.max(l,Math.min(x,h)),mix=(x,y,t)=>x+(y-x)*t,smooth=(l,h,x)=>{let t=clamp((x-l)/(h-l));return t*t*(3-2*t)};
const mobile=matchMedia('(pointer:coarse)').matches;
let renderer,world,camera,sky,stage,screenQuad,shadow,depthCam,depthMat,sceneRT,colors,style,U={},worldMat,glassMat,dirty=true,redraw=true;
const origin=new V(3.1,0,-4.1),sunDir=new V(),skyDir=new V();
let minutes=870,autoTime=false,elapsed=0,day=1,twilight=0;
/*WEATHER*/
/*STORM*/
/*MUSIC*/
/*WINDOWS*/
/*CUPBOARD*/
function setLight(t){
 minutes=(t+1440)%1440;
 let a=tau*(minutes/1440-.25),h=Math.sin(a);
 day=smooth(-.14,.19,h);
 twilight=Math.max(0,1-smooth(.01,.42,Math.abs(h-.045)));
 skyDir.set(Math.cos(a),h*1.21,.28+h*.45).normalize();
 sunDir.set(Math.cos(a),Math.max(.13,Math.abs(h)*1.21),.28+Math.abs(h)*.45).normalize();
 U.uDay.value=day;U.uTw.value=twilight;U.uSun.value=sunDir;U.uSkySun.value=skyDir;
 U.uPower.value=smooth(-.052,.165,h);U.uNight.value=1-smooth(-.08,.28,h);
 $('clock').value=minutes;$('readout').textContent=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(Math.floor(minutes%60)).padStart(2,'0');
 let label=minutes<300?'深夜':minutes<420?'清晨':minutes<690?'上午':minutes<810?'正午':minutes<1020?'午后':minutes<1140?'黄昏':'夜晚';
 $('period').textContent=label;$('clock').setAttribute('aria-valuetext',$('readout').textContent+' '+label);
 let type=day<.4?'moon':twilight>.48?'dusk':'sun';
 if($('skyIcon').dataset.type!==type){$('skyIcon').innerHTML=icons[type];$('skyIcon').dataset.type=type}
 dirty=true;redraw=true;
}
function setup(){
 renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
 renderer.autoClear=true;renderer.info.autoReset=false;
 world=new T.Scene();camera=new T.PerspectiveCamera(64,1,.024,125);camera.rotation.order='YXZ';
 const sm=mobile?1536:3072;
 shadow=new T.WebGLRenderTarget(sm,sm,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true});
 shadow.depthTexture=new T.DepthTexture(sm,sm,T.UnsignedIntType);
 depthCam=new T.OrthographicCamera(-16,16,16,-16,.2,92);
 depthMat=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
 sceneRT=new T.WebGLRenderTarget(2,2,{depthBuffer:true,samples:renderer.capabilities.isWebGL2?(mobile?0:4):0});
 sceneRT.depthTexture=new T.DepthTexture(2,2,T.UnsignedIntType);
 const noise=new Uint8Array(256*256);for(let i=0;i<noise.length;i++)noise[i]=Math.random()*255;
 const tile=new T.DataTexture(noise,256,256,T.RedFormat);tile.minFilter=T.LinearMipMapLinearFilter;tile.magFilter=T.LinearFilter;tile.generateMipmaps=true;tile.wrapS=tile.wrapT=T.RepeatWrapping;tile.needsUpdate=true;
 U={uCupboard:{value:0},uFlash:{value:0},uBolt:{value:0},uStrike:{value:new V()},uFork:{value:null},uWx:{value:wx.mix},uTracks:{value:null},uTrackCenter:{value:new T.Vector2()},uWeatherTime:{value:0},uShelter:{value:null},uMirrorVP:{value:new T.Matrix4()},uReflection:{value:null},uMirroring:{value:0},uReflected:{value:0},uClock:{value:0},uDay:{value:1},uNight:{value:0},uTw:{value:0},uPower:{value:1},uSun:{value:sunDir},uSkySun:{value:skyDir},uDepth:{value:shadow.depthTexture},uShadow:{value:new T.Matrix4()},uTexel:{value:1/sm},uTile:{value:tile},uSky:{value:null},uLamp:{value:0},uTV:{value:0},uBell:{value:0}};
 const globals=`
 uniform float uDay,uTw,uClock,uPower,uNight,uLamp,uTV,uBell;
 uniform vec3 uSun,uSkySun;
 uniform sampler2D uTile,uSky;
 float sat(float f){return clamp(f,0.,1.);}
 float n2(vec2 p){return texture2D(uTile,p/256.).r;}
 float hash(vec2 p){return fract(sin(dot(p,vec2(45.234,13.432)))*8758.54);}
 uniform vec3 uWx,uStrike;
 uniform float uCupboard,uFlash,uBolt;
 uniform sampler2D uFork;
 uniform vec2 uTrackCenter;
 uniform float uWeatherTime,uMirroring,uReflected;
 uniform sampler2D uShelter,uReflection,uTracks;
 uniform mat4 uMirrorVP;
 vec3 air(){
  vec3 base=mix(vec3(.042,.075,.165),vec3(.8,.895,1.),uDay)+uTw*vec3(.26,.045,-.125);
  vec3 grey=mix(vec3(.103,.142,.214),vec3(.755,.806,.862),uDay)
   +uTw*vec3(.105,.051,.018)-uWx.y*vec3(.18,.155,.12)*(.27+.73*uDay)
   +uWx.z*vec3(.17,.13,.105)*(.57+.43*uDay);
  return mix(base,grey,uWx.x);
 }
 vec3 haze(){return air();}
 float exposureAt(vec3 q){
  vec2 uv=(q.xy-3.)/56.+.5;
  float h=25.9-texture2D(uShelter,uv).r*32.;
  return smoothstep(-.136,-.022,q.z-h);
 }
 float ripple(vec2 xy,float speed){
  vec2 id=floor(xy);
  float rnd=hash(id+51.);
  float age=fract(uWeatherTime*speed+rnd*8.);
  vec2 r=fract(xy)-.24-.52*vec2(rnd,hash(id*2.+8.));
  float dist=length(r);
  return (1.-smoothstep(.003,.034,abs(dist-.265*age)))*(1.-age)*step(rnd,uWx.y*.59+.095);
 }
 vec3 clouds(vec3 dir){
  vec2 uv=vec2(.5-atan(-dir.z,dir.x)/6.283185-.49444,.5+asin(clamp(normalize(dir*vec3(1.,1.35,1.)).y,-1.,1.))/3.14159);
  vec3 c=texture2D(uSky,uv).rgb;
  c=mix(vec3(dot(c,vec3(.28,.57,.15))),c,1.32);
  float t=smoothstep(.0,.59,dir.y);
  vec3 blue=mix(vec3(.64,.83,1.),vec3(.12,.52,.96),t);
  c=mix(c,blue,.36*(1.-smoothstep(.44,.94,c.r)));
  float ss=max(dot(dir,uSkySun),0.);
  c=mix(c,mix(vec3(1.,.56,.32),vec3(.36,.37,.68),t)*(.63+c.r*.52),uTw*.9);
  c+=vec3(1.,.77,.51)*(.32*pow(ss,21.)+.8*pow(ss,444.)+1.25*smoothstep(.99948,.99968,ss));
  vec3 night=mix(vec3(.063,.123,.239),vec3(.018,.038,.104),t)+texture2D(uSky,uv).r*.075;
  vec2 g=uv*vec2(1350.,675.);
  night+=step(.994,hash(floor(g)))*smoothstep(.09,.36,dir.y)*(1.-smoothstep(.04,.24,length(fract(g)-.5)))*(.7+.24*sin(uClock*1.7+g.x));
  float moon=max(dot(dir,normalize(vec3(-.27,.49,-.828))),0.);
  night+=vec3(.82,.9,1.)*(smoothstep(.99945,.99957,moon)+.31*pow(moon,260.)+.11*pow(moon,18.));
  vec3 clearSky=mix(night,c,uDay+.23*uTw*(1.-uDay));
  if(uWx.x<.001)return clearSky;
  vec2 st=dir.xz/(.22+max(.0,dir.y))*7.55;
  st.x+=uWeatherTime*.114;
  float layers=n2(st)*.47+n2(st*2.06+17.)*.265+n2(st*4.15)*.165+n2(st*8.4+3.)*.1;
  float dens=smoothstep(.03,.55,dir.y);
  float billows=(layers-.5)*.62+(texture2D(uSky,uv).r-.71)*.29;
  vec3 over=air()+vec3((billows-.133)*dens)*(.21+.79*uDay);
  over+=vec3(1.,.924,.801)*pow(ss,6.)*uDay*.194*(1.-uWx.y);
  over+=uTw*vec3(.08,.035,-.01)*(1.-dens);
    vec3 sk=mix(clearSky,over,min(1.,uWx.x*1.09));
  if(uFlash>.0001){
   vec3 axis=normalize(vec3(uStrike.x,0.,uStrike.z));
   float front=dot(dir,axis);
   float halo=pow(max(.0,dot(dir,normalize(uStrike))),6.);
   float corona=(.24+.97*halo)*(.78+.61*layers);
   sk+=vec3(.59,.655,.88)*uFlash*corona*(1.-.39*uDay);
   if(front>.35){
    vec2 at=vec2(dot(dir,vec3(-axis.z,0.,axis.x)),dir.y)/front;
    at=vec2(.5+at.x/1.02,at.y/1.38);
    float bolt=texture2D(uFork,clamp(at,.001,.999)).r;
    float edges=smoothstep(.0,.06,min(at.x,1.-at.x))*smoothstep(.0,.095,min(at.y,1.-at.y));
    sk+=vec3(.86,.91,1.)*bolt*edges*uBolt*2.85;
   }
  }
  return sk;
 }`;
 sky=new T.Mesh(new T.SphereGeometry(96,40,24),new T.ShaderMaterial({uniforms:U,side:T.BackSide,depthWrite:false,depthTest:false,
 vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
 fragmentShader:globals+`varying vec3 dir;void main(){gl_FragColor=vec4(clouds(normalize(dir)),1.);}`}));
 sky.renderOrder=-100;sky.frustumCulled=false;sky.layers.set(1);camera.layers.enable(1);world.add(sky);
 const vs=`
 attribute vec4 tint;
 varying vec3 p,n;varying vec4 col;
 void main(){
 p=(modelMatrix*vec4(position,1.)).xyz;n=mat3(modelMatrix)*normal;col=tint;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`;
 const fs=globals+`
 uniform sampler2D uDepth;uniform mat4 uShadow;uniform float uTexel;
 varying vec3 p,n;varying vec4 col;
 float shadowing(vec3 N){
  vec3 q=(uShadow*vec4(p+N*.011,1.)).xyz*.5+.5;
  bool outside=any(greaterThan(abs(q.xy-.5),vec2(.497)));
  float r=0.;float z=q.z-(.000041+.000083*(1.-abs(dot(N,uSun))));
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
   r+=step(z,texture2D(uDepth,q.xy+vec2(float(i),float(j))*uTexel*.93).r);
  return outside?.79:r/9.;
 }
 float inside(vec2 a,vec2 b,vec2 x){
  vec2 d=min(x-a,b-x);return smoothstep(-.14,.12,min(d.x,d.y));
 }
 float glow(vec3 q,vec3 at,float reach){vec3 v=(q-at)/reach;return 1./(1.+dot(v,v)*3.6);}
 void main(){
  vec3 q=vec3(p.x,-p.z,p.y),N=normalize(n),V=normalize(cameraPosition-p);
  if(dot(N,V)<0.)N=-N;
  if(uMirroring>.5&&q.z<-.406)discard;
  float d=distance(p,cameraPosition);float id=col.a;
  vec3 albedo=col.rgb;
  vec3 an=abs(N);
  vec2 uv=an.y>.68?q.xy:vec2(an.x>.66?q.y:q.x,q.z);
  float variation=0.;
  if(id==1.){
   vec2 u=uv*vec2(3.,135.);u.y+=n2(uv*vec2(4.,6.))*1.8;
   variation=.12*(n2(u)-.5)+.10*(n2(u*vec2(.45,.27))-.5)+.05*(n2(u*2.2)-.5);
  }else if(id==2.){
   variation=.065*(n2(uv*110.)-.5)+.056*(n2(uv*6.)-.5);
  }else if(id==3.){
   variation=.24*(n2(uv*83.)-.5)+.19*(n2(uv*4.)-.5);
  }else if(id==4.){
   variation=.078*(n2(uv*vec2(177.,13.))-.5)+.028*sin(uv.x*1300.)*(1.-smoothstep(.8,2.8,d));
  }else if(id==5.)variation=.21*(n2(uv*5.)-.5)+.16*(n2(uv*147.)-.5);
  else if(id==6.)variation=.077*(n2(uv*117.)-.5);
  else if(id==14.){
   vec2 grain=uv*vec2(118.,2.9);
   grain.x+=1.65*n2(uv*vec2(7.,3.));
   variation=.138*(n2(grain)-.5)+.064*(n2(grain*vec2(2.3,.66))-.5);
  }else if(id==15.){
   vec2 printUV=uv*9.5;
   printUV.x+=mod(floor(printUV.y),2.)*.5;
   vec2 f=fract(printUV)-.5;
   float petal=cos(5.*atan(f.y,f.x));
   float motif=1.-smoothstep(.128,.153,length(f)-.048*petal);
   float heart=1.-smoothstep(.024,.041,length(f));
   albedo=mix(albedo,vec3(.86,.95,.843),motif*.71);
   albedo=mix(albedo,vec3(1.,.738,.33),heart);
   variation=.071*(n2(uv*121.)-.5);
  }else if(id==16.){
   vec2 weave=uv*vec2(480.,690.);
   float bars=sin(weave.x)*sin(weave.y);
   variation=.098*bars+.065*sin(weave.y)+.05*(n2(uv*82.)-.5);
  }
  albedo*=1.+variation;
  float outer=inside(vec2(0.),vec2(6.,8.31),q.xy);
  outer=max(outer,inside(vec2(5.95,2.92),vec2(8.,8.3),q.xy));
  outer=max(outer,inside(vec2(1.36,8.25),vec2(7.,12.2),q.xy));
  outer*=1.-smoothstep(2.53,2.76,q.z);
  float up=max(inside(vec2(0.,3.3),vec2(4.,8.31),q.xy),inside(vec2(3.95,5.23),vec2(5.1,8.3),q.xy))*smoothstep(2.55,2.93,q.z)*(1.-smoothstep(5.45,5.59,q.z));
  float room=max(up,outer);
  float lamp=0.;
  if(room>.001){
   vec3 at=q.z>2.72?vec3(2.52,5.34,5.21):vec3(2.,1.65,2.33);
   if(q.z>2.72){
    if(q.y>7.26)at=vec3(2.09,7.76,5.26);
    if(q.x>4.)at=vec3(4.6,6.9,5.14);
   }else if(q.y>8.3)at=vec3(q.x>5.?5.76:3.56,10.31,2.36);
   else if(q.x>6.)at=vec3(7.,q.y<4.1?3.53:q.y<6.?5.13:7.15,2.38);
   else if(q.x>4.)at=vec3(5.,q.y<3.?1.7:q.y<6.?4.4:7.43,2.36);
   else if(q.y>3.3)at=vec3(2.,5.32,2.34);
   lamp=glow(q,at,2.48)*(.46+.54*sat(dot(N,normalize(vec3(at.x-q.x,at.z-q.z,q.y-at.y)))));
  }
  float damp=uWx.y;
  float snow=uWx.z;
  float exposed=0.,cap=0.,fleck=0.;
  if(damp+snow>.001&&q.z<14.&&N.y>.035){
   exposed=exposureAt(q);
   if(exposed>.001){
    fleck=n2(q.xy*2.29)*.58+n2(q.xy*7.9)*.28+n2(q.xy*42.)*.14;
    if(snow>.001){
     float tree=id==7.?1.:0.;
     float slope=N.y+tree*.25+.235*(fleck-.5);
     float coverage=fleck+.81*snow+tree*.085;
     cap=exposed*smoothstep(.19,.71,slope)*smoothstep(.48,.88,coverage)*smoothstep(.0,.22,snow);
     cap*=1.-.086*n2(q.xy*109.);
     albedo=mix(albedo,vec3(.94,.969,1.)*(.97+.09*fleck),cap);
    }
    if(damp>.001)albedo*=1.-.28*damp*exposed;
   }
  }
  // Snow drapes over the exposed lips of walls, roof tiles and railings.
  if(snow>.04&&q.z>.1&&N.y<.23&&N.y>-.48&&room<.25&&id!=7.){
   vec2 inward=q.xy-vec2(N.x,-N.z)*.044;
   float top=25.9-texture2D(uShelter,(inward-3.)/56.+.5).r*32.;
   float lip=snow*(.045+.097*n2(q.xy*7.3)+.023*n2(q.xy*45.));
   float rim=smoothstep(-.034,-.003,top-q.z)*(1.-smoothstep(lip*.47,lip,top-q.z))*smoothstep(.04,.32,snow);
   cap=max(cap,rim);
   albedo=mix(albedo,vec3(.91,.944,.987),rim);
  }
  if(cap>.01&&q.z<-.175){
   float imprint=texture2D(uTracks,(q.xy-uTrackCenter)/9.+.5).r;
   albedo*=1.-imprint*vec3(.307,.256,.18);
  }
  float nd=max(dot(N,uSun),0.);
  float sh=shadowing(N);
  float hemis=.78+.22*N.y;
  vec3 indirect=mix(vec3(.22,.295,.49),vec3(.81,.87,.998),uDay)*hemis;
  indirect=mix(indirect,mix(vec3(.76,.57,.394),vec3(1.008,.962,.892),uDay)*(.842+.151*N.y),room);
  vec3 direct=mix(vec3(1.,.53,.286),vec3(1.,.924,.782),1.-uTw);
  float cover=uWx.x;
  indirect=mix(indirect,indirect*vec3(.895,.931,.979),cover*(1.-room));
  indirect*=1.-(.218*uWx.y+.052*cover)*(.98-.74*room)*(.5+.5*uDay);
  indirect+=uWx.z*vec3(.067,.074,.091)*(1.-room)*(.58+.42*uDay);
  float sunPower=uPower*pow(max(.0,1.-cover),1.47);
  vec3 lighting=indirect+direct*(.56*nd+.054)*sh*sunPower;
  lighting+=vec3(1.,.779,.467)*lamp*room*(.343+.761*uNight+.23*cover);
  lighting+=vec3(.2,.31,.55)*(1.-uDay)*sh*.32*nd;
  if(id==7.)lighting+=(1.-cap)*.21*(.28+sh*nd)*vec3(.86,.991,.63);
  float k=glow(q,vec3(4.09,-.21,1.72),1.59)+glow(q,vec3(8.54,-3.21,3.78),4.5)+glow(q,vec3(5.,.13,1.27),1.14);
  lighting+=vec3(1.,.693,.344)*k*(uNight+.44*uWx.y+.21*uWx.z)*.78;
  lighting+=vec3(1.,.79,.412)*glow(q,vec3(2.72,3.71,4.088),.943)*uLamp;
  lighting+=vec3(.32,.68,1.)*glow(q,vec3(.912,4.201,1.016),1.52)*uTV;
  if(uFlash>.0001){
   vec3 axis=normalize(uStrike);
   float scatter=.38+.44*max(0.,dot(N,axis))+.22*max(N.y,0.);
   float windows=0.;
   if(room>.001){
    if(q.z>2.71){
     windows=glow(q,vec3(2.29,3.33,4.36),2.41)+.8*glow(q,vec3(.04,4.91,4.3),1.95);
    }else{
     windows=glow(q,vec3(1.93,.05,1.36),2.25)+.86*glow(q,vec3(.02,2.03,1.25),2.02)
      +glow(q,vec3(.04,6.,1.3),2.66)+glow(q,vec3(1.36,10.22,1.34),2.51)
      +.78*glow(q,vec3(5.45,.07,1.32),1.95)+.83*glow(q,vec3(4.,12.1,1.43),2.18)
      +.59*glow(q,vec3(7.91,6.,1.67),2.4);
    }
   }
   float flashLight=mix(scatter,.065+.81*windows,room);
   lighting+=vec3(.64,.77,1.08)*uFlash*flashLight*(1.-.36*uDay);
  }
  if(q.x<1.08&&q.x>0.&&q.y>3.72&&q.y<7.226&&q.z>2.87&&q.z<4.942){
   float pocket=inside(vec2(.028,3.78),vec2(.98,7.194),q.xy);
   float front=smoothstep(5.52,7.1,q.y);
   float factor=.59+.19*front+.082*N.y+.125*uCupboard;
   lighting*=mix(1.,factor,pocket);
   float led=glow(q,vec3(.51,6.71,4.744),1.32);
   float lit=mix(.22,1.,smoothstep(3.65,3.83,q.z))*(.68+.32*N.y);
   lighting+=vec3(1.,.83,.62)*led*lit*(.15+.48*uCupboard);
   float seam=abs(q.z-3.77);
   lighting*=1.-.21*(1.-smoothstep(.001,.066,seam))*pocket;
  }
  vec3 c=albedo*lighting;
  float spec=pow(max(0.,dot(normalize(uSun+V),N)),id==8.?58.:24.);
  c+=sh*sunPower*spec*(id==8.?.37:id==9.?.128:.028);
  if(id==10.)c=vec3(1.,.96,.77)+vec3(.1,.074,.0)*uNight;
  if(id==11.)c=mix(c,vec3(1.,.775,.471)*(.79+.15*fract(sin(floor(q.x)+floor(q.y))*235.)),uNight*.934);
  if(id==12.)c=mix(c,vec3(.316,.73,.931)*(.861+.078*sin(q.z*496.)+.111*sin(uClock*5.+q.z*21.)),uTV);
  if(id==13.)c=mix(c,vec3(1.,.968,.701),uLamp);
  if(damp>.001&&uMirroring<.5&&exposed>.01&&N.y>.55){
   float wet=damp*exposed;
   vec2 wav=vec2(n2(q.xy*vec2(8.,59.)+uWeatherTime*.51),n2(q.xy*vec2(13.,26.)-uWeatherTime*.71))-.5;
   float run=pow(1.-sat(dot(V,N)),2.);
   float pool=smoothstep(.37,.643,fleck+.15*(damp-.5));
   float sheen=.117+.245*pool+.32*run;
   vec3 ref=air();
   if(q.z<-.32&&uReflected>.5){
    vec4 projected=uMirrorVP*vec4(p.x,-.436,p.z,1.);
    vec2 xy=projected.xy/projected.w*.5+.5;
    vec2 offset=wav*vec2(.009,.038)*(.94-.49*pool);
    vec3 sample1=texture2D(uReflection,xy+offset).rgb;
    vec3 sample2=texture2D(uReflection,xy+offset*1.76).rgb;
    ref=mix(sample1,sample2,.43);
    ref+=.056*air();
   }else sheen*=.47;
   c=mix(c,ref,wet*sheen);
   if(d<13.&&N.y>.92){
    float rings=ripple(q.xy*2.84,1.51)+ripple(q.xy*4.3+8.,1.9)*.71;
    c+=vec3(.64,.82,1.)*rings*wet*(.17+.24*pool)*(1.-smoothstep(5.,13.,d));
   }
  }
  if(cap>.05)c+=vec3(.134,.166,.23)*cap*(.63-.51*uDay);
  float alpha=1.;
  #ifdef WINDOW
   vec3 r=reflect(-V,N);vec3 skyRef=clouds(r);
   c=mix(vec3(.63,.81,.875)*(.48+.52*uDay),skyRef,.58);
   alpha=.12+.41*pow(1.-sat(dot(N,V)),3.);
   c+=uFlash*vec3(.47,.56,.8);alpha+=uFlash*.135;
   if(uWx.y>.001){
    vec2 coord=uv*vec2(63.,14.);
    float colid=floor(coord.x);
    coord.y+=uWeatherTime*(.58+hash(vec2(colid,43.))*2.1);
    float h=hash(floor(coord));
    vec2 point=fract(coord)-vec2(.25+.49*h,.41);
    float drip=(1.-smoothstep(.05,.29,length(point*vec2(1.,1.29))))*step(.78,h);
    alpha+=.42*drip*uWx.y;c+=.28*drip;
   }
  #endif
  float fog=1.-exp(-(.00026+.00047*cover+.00167*uWx.y+.0026*uWx.z)*d*d);
  c=mix(c,haze()+vec3(.42,.51,.7)*uFlash,fog*.91);
  gl_FragColor=vec4(c,alpha);
 }`;
 const opts={uniforms:U,vertexShader:vs,fragmentShader:fs,side:T.DoubleSide};
 worldMat=new T.ShaderMaterial(opts);glassMat=new T.ShaderMaterial({...opts,defines:{WINDOW:1},transparent:true,depthWrite:false});glassMat.forceSinglePass=true;
 stage=new T.Scene();screenQuad=new T.OrthographicCamera(-1,1,1,-1,0,2);screenQuad.position.z=1;
 let post=new T.ShaderMaterial({uniforms:{image:{value:sceneRT.texture},depth:{value:sceneRT.depthTexture},screen:{value:new T.Vector2(1,1)}},
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`
 varying vec2 v;uniform sampler2D image,depth;uniform vec2 screen;
 float dist(vec2 p){float z=texture2D(depth,p).x;return .024/(1.-z*(1.-.024/125.));}
 void main(){
  vec3 c=texture2D(image,v).rgb;
  float d=dist(v);float ao=0.;
  if(d<28.){
   float r=clamp(.115/d,.005,.064);
   for(int i=0;i<6;i++){
    float a=float(i)*2.39996;
    vec2 delta=vec2(cos(a)*screen.y/screen.x,sin(a))*r*(.14+.15*float(i));
    float da=d-dist(v+delta),db=d-dist(v-delta);
    ao+=clamp((max(da,db)-.005)*17.,0.,1.)*(1.-smoothstep(.14,.62,max(da,db)))*smoothstep(.004,.08,da+db);
   }
  }
  c*=1.-ao*.045;
  vec2 q=v-.5;c*=1.027-.199*dot(q,q);
  c=mix(vec3(dot(c,vec3(.26,.62,.12))),c,1.054);
  gl_FragColor=vec4(c,1.);
 }`});
 stage.add(new T.Mesh(new T.PlaneGeometry(2,2),post));
 function resize(){
  const w=innerWidth,h=innerHeight;let ratio=Math.min(devicePixelRatio,1.6,Math.sqrt((mobile?1080000:2420000)/(w*h)));
  renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
  sceneRT.setSize(canvas.width,canvas.height);camera.aspect=w/h;camera.fov=w/h<1?81:65;camera.updateProjectionMatrix();
  post.uniforms.screen.value.set(w,h);redraw=true;
 }
 resize();addEventListener('resize',resize);
}
function draw(){
 renderer.info.reset();
 if(dirty){
  depthCam.position.copy(origin).addScaledVector(sunDir,47);depthCam.lookAt(origin);depthCam.updateMatrixWorld();
  U.uShadow.value.multiplyMatrices(depthCam.projectionMatrix,depthCam.matrixWorldInverse);
  renderer.setRenderTarget(shadow);world.overrideMaterial=depthMat;renderer.render(world,depthCam);world.overrideMaterial=null;dirty=false;
 }
 U.uClock.value=elapsed;camera.updateMatrixWorld();reflectStreet();
 renderer.setRenderTarget(sceneRT);renderer.render(world,camera);renderer.setRenderTarget(null);renderer.render(stage,screenQuad);redraw=false;
}

// Door base, angle in plan, leaf width, opening angle or translation.
const doors={},interactive=[];
function door(id,label,x,y,a,len,rot,dx=0,dy=0,z=0,open=false){
 const pivot=new T.Group();pivot.position.set(x,z,-y);pivot.name=label;world.add(pivot);
 const d={id,label,x,y,a,len,rot,dx,dy,z,pivot,value:+open,goal:+open,leaves:[]};doors[id]=d;pose(d);
}
function makeDoors(){
 const q=PI/2;
 door('front','玄关大门',4.365,0,0,.879,-1.69,0,0,-.155);
 door('living','会客厅',4,2.905,-q,.85,-1.59);
 door('toilet','卫生间',6,3.125,q,.81,-q);
 door('back','厨房后门',7,11.1,q,.82,-q);
 door('nobita','大雄的房间',2.1225,7.3,0,.855,-1.63,0,0,2.88);
 door('store','走廊储物间',.12,7.432,0,.84,0,.864,0,2.88);
 door('tatami','和室移门',4,4.42,q,.905,0,0,-.902,0,true);
 door('wash','盥洗间',6,5.08,q,.725,0,0,-.722,0,true);
 door('bath','浴室移门',6.445,6.02,0,.725,0,.721,0,0,true);
 door('kitchen','餐厅移门',5,8.39,0,.96,0,-.87,0,0,true);
 door('closet','大雄的壁橱',1,5.33,q,1.5,0,0,-1.493,2.88);
 door('bedding','被褥柜',2.963,7.295,0,.908,0,-.896);
 door('deck','缘侧玻璃门',0,6.28,q,.9,0,0,-.897);
 door('west','会客厅玻璃门',0,1.62,q,.93,0,0,-.927);
 door('dining','餐厅玻璃门',1.36,10.28,q,.93,0,0,-.928);
 door('shed','院子储物间',-1.668,11.789,0,.896,0,-.876,0,-.4);
}
function pose(d){
 let v=d.value*d.value*(3-2*d.value);
 if(d.id==='store')U.uCupboard.value=v;
 d.pivot.rotation.y=d.rot*v;d.pivot.position.set(d.x+d.dx*v,d.z,-d.y-d.dy*v);
 let x=d.x+d.dx*v,y=d.y+d.dy*v,a=d.a+d.rot*v;
 d.seg=[x,y,x+Math.cos(a)*d.len,y+Math.sin(a)*d.len];d.pivot.updateMatrixWorld(true);
}
function surface(name){
 const sets=['','梁 胡桃 榉木 橡木 柚木 红木 松木 深板 棕板 木柵 格栅 雪松 深杉 枝','水泥 浅石 水磨石 玄武岩 花岗岩 墙砖 白墙 奶油 米绿 米纸 象牙白 灰泥 海盐 浅杏 淡黄','草坪','灯芯草 草席','沥青 路面','绒绿 软垫 沙发 青布 地毯','叶 翠叶 深绿 叶背 嫩 黄绿 抹茶 林 橄榄 绿','铜 铝 钢 镜 铁 车铃','瓦 瓦脊 朱红 瓷 砖 浅青 蓝灯 烤漆 · 瓦 烤漆 · 瓦脊','灯','窗暖 纱帘 窗影 窗蓝','屏'];
 if(name.startsWith('烤漆'))return 9;
 let tag=sets.findIndex(s=>s.split(' ').includes(name));return Math.max(0,tag)
}
async function model(){
 createWindows();
 const encoded='@@MODEL@@';
 const raw=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
 const data=await new Response(stream).arrayBuffer(),v=new DataView(data);
 let off=v.getUint32(0,true)+4;
 const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,off-4)));
 const pal=meta.palette.map(([name,r,g,b])=>[r**(1/2.2),g**(1/2.2),b**(1/2.2),surface(name)]);
 for(let [name,tag,glass,count,total,lo,sc] of meta.groups){
  const pos=new Float32Array(count*3),norm=new Int8Array(count*3),color=new Float32Array(count*4);
  for(let i=0;i<count;i++){
   let base=i*3;
   for(let j=0;j<3;j++){pos[base+j]=v.getUint16(off+j*2,true)*sc[j]+lo[j];norm[base+j]=v.getInt8(off+j+6)}
   let c=pal[v.getUint8(off+9)];color.set(c,4*i);
   if(c[3]===10&&name==='23')color[4*i+3]=13;
   off+=10;
  }
  let ix=count<=65535?Uint16Array:Uint32Array,end=off+total*ix.BYTES_PER_ELEMENT;
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(norm,3,true));geo.setAttribute('tint',new T.BufferAttribute(color,4));geo.setIndex(new T.BufferAttribute(new ix(data.slice(off,end)),1));off=end;
  if(tag==='store')continue;
  if(name==='21:0:0')removeOldLinen(geo);
  if(name==='14')livingSpace(pos);
  if(!tag)splitWindows(name,geo,glass);
  const obj=new T.Mesh(geo,glass?glassMat:worldMat);obj.name=name;
  if(glass)obj.layers.set(1);
  if(tag){
   let d=doors[tag];if(!d)throw Error(tag);
   obj.position.set(-d.x,-d.z,d.y);if(tag==='living'){obj.scale.z=-1;obj.position.z=-2.055}d.pivot.add(obj);obj.userData.door=d;d.leaves.push(obj);interactive.push(obj);
  }else{world.add(obj)}
  geo.computeBoundingSphere();
 }
 furnishCupboard();
 // Open fronted storage, only needed once its leaf is movable
 function board(x,y,z,w,d,h,col){
  const g=new T.BoxGeometry(w,h,d),c=new Float32Array(24*4);
  for(let i=0;i<24;i++)c.set(col,4*i);
  g.setAttribute('tint',new T.BufferAttribute(c,4));let obj=new T.Mesh(g,worldMat);obj.position.set(x,z,-y);world.add(obj)
 }
 for(let x of [-2.595,-.741])board(x,12.35,.54,.064,1.09,1.886,[.77,.73,.65,2]);
 for(let z of [-.365,.29,.94,1.438])board(-1.668,12.36,z,1.83,1.042,.054,[.49,.314,.187,1]);
 for(let z of [-.113,.49,1.16])for(let i=0;i<3;i++)board(-2.24+i*.593,12.25,z,.51,.512,.364,[.61,.46+i*.06,.296,1]);
 board(-2.14,11.781,.518,.872,.026,1.716,[.75,.725,.663,2]);
}
const p={x:4.814,y:-7.62,z:-.446,eye:-.446,yaw:0,pitch:.135,bob:0};
let radius=.167,keys=new Set(),stick=[0,0],walkPhase=0,walkAmount=0,lastFoot=0;
function boxes(a){return a.map(([x,y,u,v])=>[x,y,u,v])}
// Axis aligned floor plan. The moving leaves use oriented segments.
const lower=boxes([
 [-3.754,-2.21,4.205,-2.061],[6.025,-2.21,8.87,-2.061],[-3.76,-2.19,-3.59,13.14],[-3.75,12.957,8.87,13.143],[8.716,-2.14,8.89,9.211],[8.716,10.251,8.89,13.12],
 [-3.64,-2.66,-.83,-2.185],[6.35,-2.59,7.121,-2.142],[8.39,-2.69,8.69,-2.38],
 [-2.68,-.89,-2.184,-.335],[2.985,-1.172,3.41,-.761],[7.32,-.91,7.84,-.436],[-1,-1.602,-.561,-1.22],[-3,6.316,-2.757,6.59],
 [-2.78,2.56,-2.429,2.8],[-2.78,4.878,-2.439,5.13],[-2.644,11.741,-.683,12.976],
 [-.07,-.081,4.354,.081],[5.241,-.081,6.074,.081],[5.912,-.01,6.083,3.104],
 [-.084,0,.079,1.62],[-.084,2.55,.079,6.28],[-.084,7.18,.079,8.3],[-.07,8.224,5.012,8.373],[5.94,8.224,8.07,8.373],
 [3.923,0,4.078,2.05],[3.923,2.91,4.078,4.42],[3.923,5.325,4.078,8.3],[0,3.213,4,3.381],
 [5.922,3.944,6.078,5.08],[5.922,5.805,6.078,8.3],[6,2.846,8.078,2.992],[6,4.04,8.02,4.18],[6,5.94,6.445,6.093],[7.17,5.94,8,6.093],[7.921,2.92,8.078,8.307],
 [5.016,5.065,5.111,8.3],[1.283,8.3,1.436,10.28],[1.283,11.21,1.436,12.2],[1.288,12.123,7.081,12.284],[6.92,8.3,7.08,11.095],[6.92,11.926,7.08,12.24],
 [4.07,.177,4.519,1.27],[5.591,.151,5.84,.438],[5.579,2.139,5.929,2.804],
 [.953,.211,2.631,.942],[.953,2.346,2.631,2.93],[1.137,1.422,2.421,1.868],[.542,2.833,2.604,3.231],[3.397,.166,3.92,1.36],[.18,.21,.571,.654],
 [.199,3.549,1.044,4.338],[1.181,3.381,2.855,3.821],[1.438,4.809,2.539,5.876],[3.302,5.374,3.906,7.318],[.624,7.537,1.837,8.215],[1.04,7.253,1.379,7.564],[1.94,7.219,2.963,8.21],[2.962,7.997,3.91,8.24],
 [7.191,3.269,7.858,3.78],[7.211,4.238,7.921,5.918],[6.104,7.403,7.887,8.221],[7.125,6.416,7.498,6.759],
 [1.66,8.388,3.498,8.887],[2.644,9.864,4.334,10.719],[2.208,10.031,2.655,10.55],[4.316,10.048,4.761,10.551],[2.892,9.38,4.079,9.872],[2.892,10.698,4.079,11.181],[1.466,11.485,5.381,12.16],[6.268,9.272,6.915,10.911],
 [-24,-2.22,-3.78,15],[12.907,-2.21,25,16],[-22,-14,29,-8.61],[-22,13.066,8.806,17],
 [4.247,-.759,4.525,-.406],[5.638,-.767,5.985,-.391],
]);
const upper=boxes([[-.1,3.204,4.081,3.382],[-.099,3.3,.083,8.3],[0,8.218,5.181,8.4],[3.926,3.3,4.071,7.297],[5.02,5.182,5.182,8.3],[.07,7.222,.145,7.378],[.935,7.223,2.118,7.378],[2.984,7.223,4.04,7.378],[.931,3.3,1.07,5.33],[.931,6.832,1.07,7.29],[.093,3.373,.926,6.861],[1.357,3.479,3.024,4.181],[2.132,4.186,2.614,4.692],[3.474,5.442,3.919,7.183],[3.502,3.417,3.925,4.609],[2.902,6.751,3.48,7.201],[.108,6.83,.944,7.043]]);
function nearSeg(x,y,s){
 let [a,b,c,d]=s,u=c-a,v=d-b,k=clamp(((x-a)*u+(y-b)*v)/(u*u+v*v||1));
 return [x-a-u*k,y-b-v*k]
}
function resolve(){
 let top=p.z>2.42;
 p.x=clamp(p.x,-12.12,19.71);p.y=clamp(p.y,-8.28,12.84);
 // The fixed sill and the full travel of the rail stay clear of the visitor.
 if(top&&p.x<1.895&&p.y>7.21&&p.y<7.64)p.y=7.64;
 for(let rep=0;rep<3;rep++){
  for(let b of top?upper:lower){
   if(p.x<b[0]-radius||p.x>b[2]+radius||p.y<b[1]-radius||p.y>b[3]+radius)continue;
   const dx=p.x-clamp(p.x,b[0],b[2]),dy=p.y-clamp(p.y,b[1],b[3]),n=Math.hypot(dx,dy);
   if(n>0&&n<radius){p.x+=dx*(radius/n-1);p.y+=dy*(radius/n-1)}
  }
  for(let d of Object.values(doors)){
   if(Math.abs(p.z-d.z)>1.29)continue;
   let [x,y]=nearSeg(p.x,p.y,d.seg),n=Math.hypot(x,y),r=radius+.022;
   if(n>0&&n<r){p.x+=x*(r/n-1);p.y+=y*(r/n-1)}
  }
 }
}
function floorHeight(x,y){
 if(x>=4.05&&x<5.074&&y>5.025&&y<8.32){
  if(y<=7.285)return clamp((y-5.016)/2.265)*2.293;
  let a=Math.atan2(y-7.285,x-4.054);return 2.293+.587*smooth(0,1.49,a);
 }
 if(p.z>2.42&&x<=4.05&&y>3.28&&y<8.32)return 2.88;
 if(x>=0&&x<=6&&y>=0&&y<=8.3)return x>=4&&y<1.316?-.16:0;
 if((x>=6&&x<=8&&y>=2.92&&y<=8.3)||(x>=1.36&&x<=7&&y>=8.3&&y<=12.2))return 0;
 if(x<0&&x>-.65&&y>5.398&&y<7.19)return -.061;
 if(x>4.171&&x<6.028&&y<0&&y>-2.203)return y>-.401?-.188:-.301;
 return y<-2.17||x>8.882?-.436:-.4
}
function step(dx,dy){
 let n=Math.ceil(Math.hypot(dx,dy)/.044)||1;
 for(let i=0;i<n;i++){
  let x=p.x,y=p.y;p.x+=dx/n;p.y+=dy/n;resolve();
  // Keep a moving visitor clear of the opening arc, even when W is held down.
  for(const d of Object.values(doors)){
   if(!d.rot||!d.goal||d.value>=.84||Math.abs(d.z-p.z)>1.24)continue;
   const u=p.x-d.x,v=p.y-d.y,dist=u*u+v*v;
   if(dist>(d.len+radius+.04)**2||dist>=(x-d.x)**2+(y-d.y)**2)continue;
   if((v*Math.cos(d.a)-u*Math.sin(d.a))*d.rot>0&&u*Math.cos(d.a)+v*Math.sin(d.a)>-.19){p.x=x;p.y=y;break}
  }
  let z=floorHeight(p.x,p.y);
  if(Math.abs(z-p.z)>.52){p.x=x;p.y=y}else p.z=z;
 }
}
function locationLabel(){
 if(p.x>4.05&&p.x<5.08&&p.y>5.07&&p.y<8.31)return '木楼梯';
 if(p.z>2.41)return p.y>7.3?'二楼走廊':p.x<1?'储物间':'大雄的房间';
 if(p.y< -2.1||p.x>8.8)return p.x>8.8?'街角':'门前小路';
 if(p.y<0||p.x<0||p.y>12.2)return '庭院';
 if(p.y>8.3)return p.x<1.36||p.x>7?'后院':'餐厅与厨房';
 if(p.x>6)return p.x>8||p.y<2.92?'庭院':p.y<4.11?'卫生间':p.y<6.02?'盥洗间':'浴室';
 if(p.x>4)return p.y<1.8?'玄关':'一楼走廊';
 return p.y<3.3?'会客厅':'和室';
}

const icons={
 sun:'<circle cx="12" cy="12" r="4.4"/><path d="M12 1v2.6m0 16.8V23M1 12h2.6m16.8 0H23M4.3 4.3l1.9 1.9m11.6 11.6 1.9 1.9M4.3 19.7l1.9-1.9M17.8 6.2l1.9-1.9"/>',
 moon:'<path d="M20.8 15A9.3 9.3 0 0 1 9 3.2 9.3 9.3 0 1 0 20.8 15Z"/><path d="M17 2v6m-3-3h6"/>',
 dusk:'<path d="M2 17h20M6 21h12M6 14a6 6 0 0 1 12 0M12 2v3m-9 0 2 2m16-2-2 2"/>',
 play:'<path d="M6 4v16l13-8Z" fill="currentColor"/>',pause:'<path stroke-width="4" d="M8 5v14m8-14v14"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5"/>',audio:'<path d="M3 9h4l5-4v14l-5-4H3Zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 home:'<path d="M2 11 12 3l10 8M5 10v11h5v-7h4v7h5V10"/>',full:'<path d="M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5"/>',
 close:'<path d="m5 5 14 14M19 5 5 19"/>'};
function icon(id,name){$(id).innerHTML='<svg viewBox="0 0 24 24">'+icons[name]+'</svg>'}
let noticeId;
function toast(s){clearTimeout(noticeId);$('toast').textContent=s;$('toast').hidden=false;noticeId=setTimeout(()=>$('toast').hidden=true,2450)}
let audio,enabled=true,noiseBuf,lastBird=0;
function note(hz,target,t,volume,duration,type='sine'){
 if(!enabled||audio?.state!=='running')return;
 const a=audio.currentTime+t,src=type==='noise'?audio.createBufferSource():audio.createOscillator(),g=audio.createGain();
 if(type==='noise'){src.buffer=noiseBuf;src.playbackRate.value=hz}else{src.type=type;src.frequency.setValueAtTime(hz,a);src.frequency.exponentialRampToValueAtTime(target,a+duration*.7)}
 g.gain.setValueAtTime(.0001,a);g.gain.exponentialRampToValueAtTime(volume,a+duration*.09);g.gain.exponentialRampToValueAtTime(.0001,a+duration);
 src.connect(g);g.connect(audio.destination);src.start(a);src.stop(a+duration+.01)
}
function soundState(){
 const b=$('sound');
 icon('sound',enabled?'audio':'mute');
 b.setAttribute('aria-pressed',String(enabled));
 b.title=enabled?'关闭环境音':'开启环境音';b.setAttribute('aria-label',b.title);
 updateAudioHint()
}
function startAmbience(){
 if(!enabled)return;
 try{
  if(!audio){
   audio=new AudioContext();noiseBuf=audio.createBuffer(1,audio.sampleRate,audio.sampleRate);
   const data=noiseBuf.getChannelData(0);let x=0;
   for(let i=0;i<data.length;i++)data[i]=x=x*.97+(Math.random()-.5)*.18;
   audio.onstatechange=updateAudioHint;
   lastBird=elapsed+.68
  }
  if(audio.state==='suspended'||audio.state==='interrupted')audio.resume().catch(updateAudioHint);
 }catch{enabled=false}
 soundState()
}
function audioToggle(){
 enabled=!enabled;
 if(enabled){
  startAmbience();
  if(audio?.state==='running'){note(660,660,0,.05,.25);note(990,990,.095,.035,.32)}
  lastBird=elapsed+.55
 }else{
  stopThunder();audio?.suspend();soundState()
 }
 toast(enabled?'环境音已开启':'环境音已关闭')
}
function updateAudioHint(){
 const b=$('audioHint');
 if(b)b.hidden=!(needsGesture||(enabled&&audio&&audio.state!=='running'))
}
function armPageAudio(){
 startAmbience();
 const resume=e=>{
  if(!enabled||audio?.state==='running'||e.target.closest?.('#sound'))return;
  startAmbience()
 };
 for(const type of ['pointerdown','touchend','keydown','click'])document.addEventListener(type,resume,true)
}
function ambience(){
 if(!enabled||audio?.state!=='running'||elapsed<lastBird||wx.mix.y>.05||wx.mix.z>.05)return;
 const v=p.z<-.22?.016:.005;
 if(day>.48){let f=1850+Math.random()*850;note(f,f*1.55,0,v,.19);note(f*1.27,f*.86,.18,v,.188);note(f*.97,f*1.4,.385,v*.8,.162)}
 else for(let j=0;j<5;j++)note(3700,3880,j*.083,.38*v,.055);
 lastBird=elapsed+1.5+Math.random()*4;
}
const props=[
 {x:6.33,y:-2.28,z:.582,name:'按门铃',key:'bell'},
 {x:2.781,y:3.676,z:3.93,name:'台灯',key:'lamp'},
 {x:.879,y:4.17,z:.813,name:'电视',key:'tv'}
];
const ray=new T.Raycaster();ray.far=2.22;
// Block picking through solid partitions, keeping the doorway itself accessible.
const partitions=[lower.slice(16,lower.findIndex(b=>b[0]===4.07)),upper.slice(0,10)];
function blocked(x,y){
 const dx=x-p.x,dy=y-p.y;
 for(const [l,b,r,t] of partitions[+(p.z>2.42)]){
  const x1=(l-p.x)/(dx||1e-9),x2=(r-p.x)/(dx||1e-9);
  const y1=(b-p.y)/(dy||1e-9),y2=(t-p.y)/(dy||1e-9);
  if(Math.max(Math.min(x1,x2),Math.min(y1,y2),.001)<Math.min(Math.max(x1,x2),Math.max(y1,y2),.997))return true
 }
 return false
}
function nearest(u=0,v=0,loose=true){
 camera.updateMatrixWorld();ray.setFromCamera({x:u,y:v},camera);
 let best=null,score=Infinity;
 const dir=ray.ray.direction;
 const hits=ray.intersectObjects(interactive,false).filter(h=>!blocked(h.point.x,-h.point.z));
 const win=pickWindow(dir,loose);
 if(hits.length){best=hits[0].object.userData.door;score=hits[0].distance*.44}
 for(let obj of [...Object.values(doors),...props]){
  let door=!!obj.seg,pt=door?[[obj.x+.5*obj.len*Math.cos(obj.a),obj.y+.5*obj.len*Math.sin(obj.a)],[(obj.seg[0]+obj.seg[2])*.5,(obj.seg[1]+obj.seg[3])*.5]]:[[obj.x,obj.y]];
  for(let [x,y] of pt){
   let delta=new V(x,obj.z+(door?1.15:0),-y).sub(camera.position),l=delta.length();
   let horizontal=Math.hypot(delta.x,delta.z),prod=dir.dot(delta)/l;
   if(l>2.23||Math.abs(delta.y)>(door?1.07:1.21)||horizontal>(door?1.88:1.52))continue;
   let bearing=(delta.x*dir.x+delta.z*dir.z)/(horizontal*Math.hypot(dir.x,dir.z)||1);if(door?(bearing<(loose?.871:.955)||prod<.09):prod<.912)continue;
   let rank=l*(1.34-prod)+(door?.24:0);
   if(win&&obj.key==='lamp'&&prod<.979)continue;
   if(rank<score&&!blocked(x,y)){best=obj;score=rank}
  }
 }
 if(win&&(!best||(best.seg?(!hits.length||hits[0].distance>win.t+.025):score>win.t*.42)))return win.w;
 return best
}
function interact(obj=focusItem){
 if(!obj){toast('靠近门窗或物品，按 E 或点击操作');return}
 if(obj.isWindow){toggleWindow(obj);return}
 if(obj.key){
  if(obj.key==='bell'){
   note(784,784,0,.16,.843);note(622,622,.438,.126,1.32);toast('叮咚 · 野比家');
  }else{
   let value=obj.key==='tv'?U.uTV:U.uLamp;value.value=1-value.value;
   note(660,118,0,.06,.055);toast(obj.name+(value.value?'已打开':'已关闭'));redraw=true
  }
  return
 }
 obj.goal=1-obj.goal;
 if(obj.goal&&obj.rot){
  const side=Math.sign(obj.rot),nx=-Math.sin(obj.a)*side,ny=Math.cos(obj.a)*side;
  const signed=(p.x-obj.x)*nx+(p.y-obj.y)*ny;
  const along=(p.x-obj.x)*Math.cos(obj.a)+(p.y-obj.y)*Math.sin(obj.a);
  if(signed>0&&signed<obj.len+.225&&along>-.18&&along<obj.len+.1){
   let x=obj.x+Math.cos(obj.a)*clamp(along,.29,obj.len-.243)+nx*(obj.len+.258);
   let y=obj.y+Math.sin(obj.a)*clamp(along,.29,obj.len-.243)+ny*(obj.len+.258);
   if(obj.id==='front')x=4.814;
   yielding={obj,x,y,fromX:p.x,fromY:p.y,t:0}
  }
 }
 if(!obj.rot)note(.63,.73,0,.17,.504,'noise');else{note(337,109,0,.04,.152);note(147,183,.057,.018,.361,'triangle')}
 redraw=true;
}
function animateDoors(dt){
 if(yielding){let b=yielding;b.t+=dt/.344;let u=smooth(0,1,b.t);step(mix(b.fromX,b.x,u)-p.x,mix(b.fromY,b.y,u)-p.y);redraw=true;if(b.t>=1||!b.obj.goal)yielding=null}
 for(const d of Object.values(doors)){
  if(d.value===d.goal||yielding?.obj===d)continue;
  const old=d.value,dir=Math.sign(d.goal-old);
  d.value=clamp(old+dir*dt*(d.rot?1.62:1.88));pose(d);
  const r=Math.hypot(...nearSeg(p.x,p.y,d.seg));
  if(r<radius+.014&&Math.abs(d.z-p.z)<1.24){
   d.value=old;pose(d);d.goal=dir<0?1:0;
   toast('请退后半步，留出开门的空间');
  }
  if(d.value===d.goal&&d.goal===0)note(128,63,0,.086,.142);
  dirty=true;redraw=true
 }
}
let focusItem,prevLabel='',yielding=null;
function updatePrompt(){
 focusItem=nearest();
 $('hud').classList.toggle('inspecting',!!(focusItem?.goal&&['store','closet'].includes(focusItem.id)));
 let title=focusItem?(focusItem.seg||focusItem.isWindow?(focusItem.goal?'关上':'打开')+focusItem.label:focusItem.key==='bell'?focusItem.name:'开关'+focusItem.name):'';
 if(title!==prevLabel){
  $('prompt').hidden=!title;$('prompt').querySelector('span').textContent=title;$('aim').classList.toggle('active',!!title);prevLabel=title
 }
 let label=locationLabel();
 if($('where').textContent!==label)$('where').textContent=label
}
const places=[
 [['街边起点',4.814,-7.62,0,.135],['院门',4.814,-1.812,0,-.112],['庭院',-2.109,.115,.264,-.032],['后院',8.323,9.51,-1.23,-.094]],
 [['玄关',4.916,.788,0,-.1],['会客厅',3.178,1.623,-1.571,-.125],['和室',2.286,6.801,3.189,-.196],['餐厅',5.588,9.083,-1.033,-.149],['浴室',6.541,6.443,.879,-.281],['楼梯口',4.585,4.667,0,.381]],
 [['大雄的房间',2.545,6.926,3.145,-.139],['书桌',2.364,4.893,3.085,.062],['漫画书架',1.655,5.228,1.162,-.153],['二楼走廊',3.749,7.797,-1.57,-.093],['走廊储物间',.562,8.031,3.154,-.47]]
];
let mapFloor=0;
function warp(place,f){
 yielding=null;
 const [label,x,y,yaw,pitch]=place;
 p.seated=place===places[2][1];p.sit=p.seated?.371:0;
 Object.assign(p,{x,y,yaw,pitch,z:f===2?2.88:0});p.eye=p.z=floorHeight(x,y);walkAmount=0;keys.clear();stick=[0,0];resolve();
 camera.position.set(p.x,p.eye+1.545-p.sit,-p.y);
 camera.rotation.set(p.pitch,-p.yaw,0,'YXZ');
 closeMap();updatePrompt();toast(label);redraw=true;
}
function drawMap(f){
 mapFloor=f;
 $('floorBtns').innerHTML=['庭院','一楼','二楼'].map((s,i)=>'<button class="'+(i===f?'chosen':'')+'">'+s+'</button>').join('');
 [...$('floorBtns').children].forEach((b,i)=>b.onclick=()=>drawMap(i));
 $('places').innerHTML=places[f].map((v,i)=>'<button><i>'+(i+1)+'</i>'+v[0]+'</button>').join('');
 const svg=$('plan'),scale=[.55,.4,.236][f],size=scale*1.14;
 svg.setAttribute('viewBox',['-4.7 -14.3 15 23.1','-1 -13.1 10.1 14.2','-.6 -8.91 6.39 6.391'][f]);
 const shape=['M-3.68 2.14V-13H8.8V-10.3M8.8-9.2V2.14H6.05M-3.68 2.14H4.18M0 0H6V-2.92H8V-8.3H7V-12.2H1.36V-8.3H0Z','M0 0H6V-2.92H8V-8.3H7V-12.2H1.36V-8.3H0ZM0-3.3H4M4 0V-8.3M0-8.3H8M6-2.92V-8.3M6-4.11H8M6-6.02H8M5.06-5.08V-8.3','M0-3.3H4V-5.22H5.1V-8.3H0ZM1-3.3V-7.3M0-7.3H4V-5.22'][f];
 svg.innerHTML='<path d="'+shape+'" stroke="#c4d8df" stroke-width="'+scale*.18+'" fill="rgba(137,179,186,.13)" stroke-linejoin="round"/>'+places[f].map((a,i)=>'<g transform="translate('+a[1]+' '+(-a[2])+')"><circle r="'+size+'" fill="#ffda89"/><text fill="#182d39" text-anchor="middle" y="'+size*.432+'" font-size="'+size*1.24+'" font-weight="bold">'+(i+1)+'</text></g>').join('')+'<path id="dot" fill="#5ef7db" stroke="#15333d" stroke-width=".08" d="M0 -1.43 .94 .86 0 .48 -.94 .86Z"/>';
 [...$('places').children].forEach((b,i)=>{b.onclick=svg.querySelectorAll('g')[i].onclick=()=>warp(places[f][i],f)});updateMap()
}
function currentFloor(){return p.z>2.35?2:p.z<-.23||p.x<0?0:1}
function updateMap(){
 const a=$('dot');if(!a)return;
 a.style.display=currentFloor()===mapFloor?'':'none';
 a.setAttribute('transform','translate('+p.x+' '+(-p.y)+') rotate('+(p.yaw*180/PI)+') scale('+[.69,.444,.266][mapFloor]+')')
}
function closeMap(){$('panel').hidden=true;$('mapbtn').setAttribute('aria-pressed','false')}
function toggleMap(){
 if(!$('panel').hidden){closeMap();return}
 document.exitPointerLock?.();$('hud').hidden=false;$('panel').hidden=false;$('mapbtn').setAttribute('aria-pressed','true');drawMap(currentFloor())
}
function auto(v){autoTime=v;icon('clockPlay',v?'pause':'play');$('clockPlay').setAttribute('aria-pressed',v);$('clockPlay').title=v?'暂停时间':'自动昼夜循环 · 2 分钟一天'}
async function full(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('当前浏览器暂不支持全屏')}}
function bind(){
 armPageAudio();icon('home','home');icon('full','full');icon('close','close');auto(false);
 $('clock').oninput=e=>{auto(false);setLight(+e.target.value)};$('clockPlay').onclick=()=>auto(!autoTime);
 $('deskRain').onclick=deskVisit;
 $('mapbtn').onclick=toggleMap;$('close').onclick=closeMap;$('home').onclick=()=>warp(places[0][0],0);$('sound').onclick=audioToggle;$('full').onclick=full;$('prompt').onclick=()=>interact();
 addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  if(e.code==='Escape'){closeMap();$('hud').hidden=false;return}
  if(e.target.type==='range'&&e.code.startsWith('Arrow'))return;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS','KeyA','KeyD','KeyE'].includes(e.code))e.preventDefault();
  keys.add(e.code);
  if(e.repeat)return;
  switch(e.code){
   case 'KeyC':selectWeather((wx.mode+1)%4);break;
   case 'KeyE':interact();break;
   case 'KeyF':full();break;
   case 'KeyM':toggleMap();break;
   case 'KeyH':$('hud').hidden=!$('hud').hidden;break;
   case 'KeyR':warp(places[0][0],0);break;
   case 'KeyT':auto(!autoTime);break;
  }
 });
 addEventListener('keyup',e=>keys.delete(e.code));
 const clear=()=>{keys.clear();drag=null;resetStick()};
 addEventListener('blur',clear);document.addEventListener('visibilitychange',clear);
 let drag=null;
 function turn(dx,dy,k){p.yaw+=dx*k;p.pitch=clamp(p.pitch-dy*k,-1.44,1.44);redraw=true}
 canvas.onpointerdown=e=>{
  canvas.focus({preventScroll:true});closeMap();
  if(document.pointerLockElement===canvas){if(e.button===0)interact();return}
  if(e.button!==0||drag)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,move:0};canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId||document.pointerLockElement)return;
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;drag.move+=Math.hypot(dx,dy);
  if(drag.move>3)turn(dx,dy,e.pointerType==='touch'?.0051:.0037)
 };
 canvas.onpointerup=e=>{
  if(drag&&e.pointerId===drag.id){
   if(drag.move<5){let o=nearest(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight,false);if(o)interact(o)}
   drag=null
  }
 };
 canvas.onpointercancel=()=>drag=null;
 document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas)turn(e.movementX,e.movementY,.00218)});
 canvas.ondblclick=async()=>{if(mobile||focusItem)return;try{await canvas.requestPointerLock();toast('自由环顾已开启 · 按 Esc 释放鼠标')}catch{toast('按住鼠标左键拖动即可环顾')}};
 document.addEventListener('pointerlockchange',()=>{drag=null});
 let pad=$('pad'),holding=-1;
 function movePad(e){
  if(e.pointerId!==holding)return;
  let r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  let len=Math.max(35,Math.hypot(x,y));stick=[x/len,-y/len];pad.firstChild.style.transform='translate('+x*35/len+'px,'+y*35/len+'px)'
 }
 function resetStick(){stick=[0,0];holding=-1;pad.firstChild.style.transform=''}
 pad.onpointerdown=e=>{holding=e.pointerId;pad.setPointerCapture(holding);movePad(e)};pad.onpointermove=movePad;pad.onpointerup=pad.onpointercancel=resetStick;
}
let prev=0,prevLight=0,frameTime=0,clockTimer=0;
function tick(ms){
 let seconds=prev?(ms-prev)*.001:.016;
 let dt=prev?clamp((ms-prev)*.001,0,.079):.016;prev=ms;elapsed+=dt;
 if(autoTime){clockTimer+=dt;if(clockTimer>.088){setLight(minutes+clockTimer*12);clockTimer=0}}
 let key=k=>Number(keys.has(k)),fx=key('KeyD')-key('KeyA')+stick[0],fy=key('KeyW')-key('KeyS')+stick[1];
 let len=Math.max(1,Math.hypot(fx,fy)),run=key('ShiftLeft')||key('ShiftRight'),speed=run?3.19:1.76;
 let dx=key('ArrowRight')-key('ArrowLeft'),dy=key('ArrowUp')-key('ArrowDown');
 if(dx||dy){p.yaw+=dx*dt*1.83;p.pitch=clamp(p.pitch+dy*dt*1.36,-1.44,1.44);redraw=true}
 let x=p.x,y=p.y;
 if((fx||fy)&&!yielding){let g=dt*speed/len;step((fx*Math.cos(p.yaw)+fy*Math.sin(p.yaw))*g,(fy*Math.cos(p.yaw)-fx*Math.sin(p.yaw))*g);redraw=true}
 let distance=Math.hypot(p.x-x,p.y-y);
 walkAmount=mix(walkAmount,distance>.0002?1:0,1-Math.exp(-12*dt));walkPhase+=distance*9.48;
 if(distance>.0002&&walkPhase-lastFoot>6.23){
  lastFoot=walkPhase;stampTrack();note(p.z<-.2?.72:.42,.6,0,.095,.17,'noise');note(98,49,0,.033,.14)
 }
 if(walkAmount>.005||Math.abs(p.eye-p.z)>.001)redraw=true;
 p.eye=mix(p.eye,p.z,1-Math.exp(-17*dt));
 if(distance>.0001)p.seated=false;
 p.sit=mix(p.sit||0,p.seated?.371:0,1-Math.exp(-10*dt));
 if(!p.seated&&p.sit>.0001)redraw=true;
 $('hud').classList.toggle('seated',!!p.seated);
 animateDoors(dt);updateWindows(dt);updateWeather(seconds);camera.position.set(p.x,p.eye+1.545-p.sit+Math.sin(walkPhase)*.017*walkAmount,-p.y);
 camera.rotation.set(p.pitch,-p.yaw,Math.sin(walkPhase*.5)*.004*walkAmount,'YXZ');
 ambience();
 if(!('hidden' in document)||!document.hidden){
  if(redraw||dirty||U.uTV.value||((ms-frameTime)>280&&day<.5)){
   draw();frameTime=ms;updatePrompt();if(!$('panel').hidden)updateMap()
  }
 }
 requestAnimationFrame(tick);
}
async function main(){
 bindMusic();setup();bind();initStorm();bindWeather();makeDoors();setLight(minutes);
 const env=new T.TextureLoader().loadAsync('data:image/jpeg;base64,@@SKY@@');
 await model();$('loading').textContent='正在点亮街区…';U.uSky.value=await env;
 U.uSky.value.wrapS=T.RepeatWrapping;initWeather();
 tick(performance.now());
 $('load').style.opacity=0;setTimeout(()=>$('load').remove(),490);
}
main().catch(e=>{console.error(e);$('loading').textContent='无法加载场景。请使用支持 WebGL 2 的新版浏览器。 '+e.message});
