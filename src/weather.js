// Weather state. The three controls keep separate strengths between switches.
const forecast=[
 ['晴天','#ffda89','<circle cx="12" cy="12" r="4.8"/><path d="M12 1.4v2.3m0 16.6v2.3M1.4 12h2.3m16.6 0h2.3M4.5 4.5l1.7 1.7m11.6 11.6 1.7 1.7M4.5 19.5l1.7-1.7M17.8 6.2l1.7-1.7"/>'],
 ['阴天','#d4e0ea','<path d="M5.5 20a4 4 0 1 1 .5-8 5.8 5.8 0 0 1 11.5.5 3.8 3.8 0 1 1 0 7.5Z"/><path d="M9 5.2A6 6 0 0 1 19.6 9a4 4 0 0 1 3 3"/>'],
 ['雨天','#97d8ff','<path d="M5.5 15a4 4 0 0 1 .3-8 6.2 6.2 0 0 1 12.1.9A3.6 3.6 0 1 1 19 15M9 13l-2 5m7-5-3.7 9m7-5-1.7 4"/>'],
 ['下雪','#d9f5ff','<path d="M12 1v22M9 3l3 3 3-3M9 21l3-3 3 3M2.5 6.5l19 11M2.5 17.5l19-11M2.8 10.4l4-1.4-.6-4M17.8 19l-.6-4 4-1.4M2.8 13.6l4 1.4-.6 4M17.8 5l-.6 4 4 1.4"/>']
];
const wx={mode:0,amount:[0,89,74,80],target:new T.Vector3(),mix:new T.Vector3(),time:0};
function selectWeather(i){
 if(wx.mode!==i)armStorm(i);
 wx.mode=i;
 const a=wx.amount[i]/100;
 wx.target.set([0,.23+.77*a,.78+.22*a,.66+.31*a][i],i===2?a:0,i===3?a:0);
 $('timebar').style.setProperty('--tint',forecast[i][1]);
 [...$('weather').children].forEach((el,k)=>el.setAttribute('aria-pressed',k===i));
 $('strength').hidden=i===0;
 $('amountLabel').textContent=['','云量','雨量','雪量'][i];
 $('amount').value=wx.amount[i];$('amountOut').textContent=wx.amount[i]+'%';
 redraw=true;
}
function bindWeather(){
 forecast.forEach(([name,tint,svg],i)=>{
  const b=document.createElement('button');b.title=name+' · C 切换天气';b.setAttribute('aria-label',name);
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+svg+'</svg><span>'+name+'</span>';
  b.onclick=()=>selectWeather(i);$('weather').append(b)
 });
 $('amount').oninput=e=>{wx.amount[wx.mode]=+e.target.value;selectWeather(wx.mode)};
 selectWeather(0);
}
// Render a vertical depth map from 26 m above the street. The projection covers
// the entire walkable area. Keep the roof mask independent of solar direction.
let shelter,mirrorRT,mirrorCam,particles;
function initWeather(){
 const w=mobile?1024:2048;
 shelter=new T.WebGLRenderTarget(w,w,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
 shelter.depthTexture=new T.DepthTexture(w,w,T.UnsignedIntType);
 const top=new T.OrthographicCamera(-28,28,28,-28,.1,32.1);
 top.position.set(3,26,-3);top.up.set(0,0,-1);top.lookAt(3,0,-3);
 const wires=world.getObjectByName('76:0:0');
 if(wires)wires.visible=false;
 world.overrideMaterial=depthMat;renderer.setRenderTarget(shelter);renderer.render(world,top);
 if(wires)wires.visible=true;
 makeTracks();
 renderer.setRenderTarget(null);world.overrideMaterial=null;U.uShelter.value=shelter.depthTexture;
 mirrorRT=new T.WebGLRenderTarget(2,2);
 mirrorCam=new T.PerspectiveCamera();mirrorCam.layers.enable(1);
 particles=[makeFall(false),makeFall(true)];
}
let reflectionKey='';
function reflectStreet(){
 if(wx.mix.y<.003||p.z>-.22||p.y>-.9&&p.x<8.65){U.uReflected.value=0;return}
 U.uReflected.value=1;
 const key=[camera.matrixWorld.elements.join(','),camera.aspect,canvas.width,minutes,Math.round(U.uFlash.value*30),Math.round(wx.mix.y*16),doors.front.value,doors.back.value].join('/');
 if(key===reflectionKey)return;
 reflectionKey=key;
 const s=Math.min(1,(mobile?432:748)/Math.max(canvas.width,canvas.height));
 mirrorRT.setSize(Math.ceil(canvas.width*s),Math.ceil(canvas.height*s));
 const c=mirrorCam;
 c.projectionMatrix.copy(camera.projectionMatrix);
 c.position.copy(camera.position);c.position.y=-.872-c.position.y;
 const heading=camera.getWorldDirection(new V());heading.y*=-1;
 c.up.set(0,1,0).applyQuaternion(camera.quaternion);c.up.y*=-1;
 c.lookAt(heading.add(c.position));c.updateMatrixWorld();
 U.uMirrorVP.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
 U.uMirroring.value=1;U.uReflection.value=null;
 renderer.setRenderTarget(mirrorRT);renderer.render(world,c);
 U.uReflection.value=mirrorRT.texture;U.uMirroring.value=0;
}
function updateWeather(seconds){
 wx.time+=Math.min(.25,seconds);
 U.uWeatherTime.value=wx.time;
 if(!wx.mix.equals(wx.target)){
  wx.mix.lerp(wx.target,1-Math.exp(-4.1*Math.min(.18,seconds)));
  if(wx.mix.distanceTo(wx.target)<.0015)wx.mix.copy(wx.target);
  redraw=true
 }
 for(let i=0;i<2;i++){
  const f=particles[i],v=i?wx.mix.z:wx.mix.y;
  f.visible=v>.002;
  if(f.visible){f.geometry.instanceCount=Math.floor(f.userData.count*(.08+.92*v));redraw=true}
 }
 if(wx.mix.x>.01&&wx.time-(wx.lastRefresh||0)>.115){wx.lastRefresh=wx.time;redraw=true}
 if(wx.mix.z===0&&wx.steps.length){wx.steps.length=0;drawTracks()}
 if(wx.steps.length&&wx.time-wx.lastTrackPaint>.55)drawTracks();
 updateWeatherAudio();updateStorm();
}

// Wrapped world-space particles retain their paths while walking and turning.
function makeFall(snow){
 const count=(snow?6300:9900)*(mobile?.52:1)|0;
 const g=new T.InstancedBufferGeometry(),seed=new Float32Array(count*4);
 for(let j=0;j<seed.length;j++)seed[j]=Math.random();
 g.setAttribute('seed',new T.InstancedBufferAttribute(seed,4));
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
 g.setIndex([0,1,2,0,2,3]);g.instanceCount=count;
 const mat=new T.ShaderMaterial({
  defines:snow?{FLAKE:1}:{},uniforms:U,transparent:true,side:T.DoubleSide,depthWrite:false,
  vertexShader:`
   attribute vec4 seed;
   uniform float uWeatherTime;
   uniform vec3 uWx;
   varying vec2 uvDrop;
   varying float opacity;
   varying vec3 spot;
   void main(){
    float t=uWeatherTime,phase=seed.y*6.283;
    vec2 drift=vec2(0.);
    #ifdef FLAKE
     float speed=.56+seed.w*.97, amount=uWx.z;
     drift=vec2(.34*t+.39*sin(t*.89+phase)+.12*sin(t*1.6+seed.w*13.),.225*sin(t*1.3+seed.x*23.)-.084*t);
    #else
     float speed=8.4+seed.w*5.8,amount=uWx.y;
     drift=vec2(t*1.42+.27*sin(t*.79+phase),t*.39);
    #endif
    vec3 c=vec3(0.);
    c.xz=cameraPosition.xz+mod(seed.xz*32.+drift-cameraPosition.xz+16.,32.)-16.;
    c.y=mod(seed.y*14.-speed*t,14.)-1.;
    float d=distance(c,cameraPosition);
    float alpha=smoothstep(.21,1.18,d)*(1.-smoothstep(10.,16.,d))*(1.-smoothstep(10.,13.,c.y));
    vec4 eye=viewMatrix*vec4(c,1.);
    #ifdef FLAKE
     float radius=(.009+.02*seed.w*seed.w+.00173*d)*(.93+.16*sin(phase+t*3.));
     eye.xy+=position.xy*radius;
     opacity=alpha*(.56+.44*seed.x)*smoothstep(.0,.09,amount);
    #else
     vec3 vel=mat3(viewMatrix)*vec3(1.42+.21*cos(t*.79+phase),-speed,.39);
     vec2 n=normalize(vec2(-vel.y,vel.x)+.00001);
     eye.xy+=n*position.x*(.002+.00131*d);
     eye.xyz+=vel*position.y*(.005+.006*seed.x);
     opacity=alpha*(.12+.32*seed.z)*smoothstep(.0,.09,amount);
    #endif
    uvDrop=position.xy;
    spot=c+vec3(dot(eye.xyz-(viewMatrix*vec4(c,1.)).xyz,viewMatrix[0].xyz),dot(eye.xyz-(viewMatrix*vec4(c,1.)).xyz,viewMatrix[1].xyz),dot(eye.xyz-(viewMatrix*vec4(c,1.)).xyz,viewMatrix[2].xyz));
    gl_Position=projectionMatrix*eye;
   }`,
  fragmentShader:`
   varying vec2 uvDrop;
   varying vec3 spot;
   varying float opacity;
   uniform sampler2D uShelter;
   uniform float uDay;
   void main(){
    if(opacity<.005)discard;
    float z=25.9-texture2D(uShelter,(vec2(spot.x,-spot.z)-3.)/56.+.5).r*32.;
    if(spot.y<z+.016)discard;
    float warm=1.-smoothstep(0.,3.65,distance(spot,vec3(4.44,1.55,.78)));
    #ifdef FLAKE
     float a=(1.-smoothstep(.28,1.,length(uvDrop)))*opacity;
     vec3 col=mix(vec3(.69,.8,1.),vec3(.99,1.,1.),uDay);
    #else
     float a=opacity*(1.-abs(uvDrop.x))*(1.-smoothstep(.38,1.,abs(uvDrop.y)));
     vec3 col=mix(vec3(.51,.68,.95),vec3(.82,.92,1.),uDay);
    #endif
    gl_FragColor=vec4(mix(col,vec3(1.,.91,.72),warm*(1.-uDay)),a);
   }`
 });
 mat.forceSinglePass=true;
 const o=new T.Mesh(g,mat);o.visible=false;o.userData.count=count;o.frustumCulled=false;o.renderOrder=2;
 camera.layers.enable(2);o.layers.set(2);world.add(o);return o
}
// Sound beds use filtered noise, no recordings or network requests.
let beds;
function updateWeatherAudio(){
 if(!enabled||audio?.state!=='running')return;
 const rain=wx.mix.y;
 if(!beds){
  const buf=audio.createBuffer(1,audio.sampleRate*5,audio.sampleRate);
  const a=buf.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=2*Math.random()-1;
  const layer=(type,hz)=>{
   const s=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();
   s.buffer=buf;s.loop=true;f.type=type;f.frequency.value=hz;f.Q.value=.57;g.gain.value=0;
   s.connect(f).connect(g).connect(audio.destination);s.start(0,Math.random()*4);
   return {f,g:g.gain}
  };
  beds=[layer('lowpass',300),layer('bandpass',2600),layer('lowpass',570)];
 }
 const sheltered=p.z>-.21&&p.x>0&&p.x<8.1&&p.y>0&&p.y<12.22;
 const [wind,rush,rumble]=beds,now=audio.currentTime;
 wind.g.setTargetAtTime((.101*wx.mix.x+.087*wx.mix.z)*(.87+.2*Math.sin(wx.time*.79))*(sheltered?.28+.57*breeze:1),now,.29);
 rush.g.setTargetAtTime(.122*rain*(sheltered?.25+.66*breeze:1),now,.2);
 rush.f.frequency.setTargetAtTime(sheltered?910+2080*breeze:3270,now,.15);
 rumble.g.setTargetAtTime(.165*rain*(sheltered?.6+.34*breeze:1),now,.23);
 if(rain>.03&&wx.time>(wx.drip||0)){
  note(630+Math.random()*1100,260,0,(sheltered?.005:.012)*rain,.05,'sine');
  wx.drip=wx.time+(.045+Math.random()*.29)/(rain+.1)
 }
}

// Draw only recent sole impressions into a local ground mask. Snow covers them
// again over time. Foot placement alternates at each actual walking step.
function makeTracks(){
 const c=document.createElement('canvas');c.width=c.height=mobile?640:1152;
 wx.ctx=c.getContext('2d');wx.steps=[];wx.lastTrackPaint=0;wx.side=1;
 const tex=new T.CanvasTexture(c);tex.flipY=false;tex.generateMipmaps=false;
 tex.minFilter=T.LinearFilter;U.uTracks.value=tex;
}
function stampTrack(){
 if(wx.mix.z<.19||p.z>-.20)return;
 const side=wx.side=-wx.side;
 wx.steps.push([p.x+side*.103*Math.cos(p.yaw),p.y-side*.103*Math.sin(p.yaw),p.yaw+side*.09,wx.time]);
 drawTracks()
}
function drawTracks(){
 const ctx=wx.ctx,size=ctx.canvas.width;
 wx.lastTrackPaint=wx.time;
 wx.steps=wx.steps.filter(t=>wx.time-t[3]<23);
 ctx.clearRect(0,0,size,size);
 const k=size/9;
 U.uTrackCenter.value.set(p.x,p.y);
 for(const [x,y,a,t] of wx.steps){
  if(Math.abs(x-p.x)>4.3||Math.abs(y-p.y)>4.3)continue;
  ctx.save();ctx.translate((x-p.x+4.5)*k,(y-p.y+4.5)*k);ctx.rotate(-a);ctx.scale(k,k);
  ctx.fillStyle='rgba(255,255,255,'+(1-smooth(3,23,wx.time-t))+')';
  ctx.beginPath();ctx.ellipse(0,.056,.055,.088,0,0,tau);ctx.fill();
  ctx.beginPath();ctx.roundRect(-.046,-.131,.092,.087,.032);ctx.fill();
  ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=.42;
  for(const y of [-.098,-.073,.01,.042,.074,.106])ctx.fillRect(-.043,y,.086,.009);
  ctx.restore()
 }
 U.uTracks.value.needsUpdate=true
}
