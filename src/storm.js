// A strike is tied to a compass bearing, not to the camera. Both the sky
// and the street reflection sample the same branching discharge texture.
const storm={on:!matchMedia('(prefers-reduced-motion: reduce)').matches,active:null,next:Infinity,serial:0};
const range=(a,b)=>a+Math.random()*(b-a);
function initStorm(){
 const c=document.createElement('canvas');c.width=768;c.height=1024;
 storm.ctx=c.getContext('2d');const tex=new T.CanvasTexture(c);tex.minFilter=T.LinearMipMapLinearFilter;
 U.uFork.value=tex;
 const b=$('storm');
 function sync(){b.setAttribute('aria-pressed',storm.on);b.title=storm.on?'关闭雷电，保留雨声':'开启雷电和闪光';b.querySelector('span').textContent=storm.on?'雷电开':'雷电关'}
 b.onclick=()=>{storm.on=!storm.on;sync();armStorm(wx.mode,true)};
 document.addEventListener('visibilitychange',()=>armStorm(wx.mode,true));
 sync()
}
function armStorm(mode,manual=false){
 $('storm').hidden=mode!==2;
 storm.active=null;storm.serial=0;
 storm.next=mode===2&&storm.on&&!document.hidden?performance.now()*.001+(manual?1.65:range(3.5,5.2)):Infinity;
 U.uFlash.value=0;U.uBolt.value=0;redraw=true;
 stopThunder()
}
function drawBolt(){
 const c=storm.ctx;
 c.fillStyle='#000';c.fillRect(0,0,768,1024);
 c.lineJoin='round';c.lineCap='round';
 function branch(x,y,x2,y2,depth){
  const pts=[[x,y]];
  function split(a,b,u,v,n){
   if(!n){pts.push([u,v]);return}
   const scale=Math.hypot(u-a,v-b),mid=(a+u)*.5+range(-.19,.19)*scale,level=(b+v)*.5+range(-.087,.087)*scale;
   split(a,b,mid,level,n-1);split(mid,level,u,v,n-1)
  }
  if(!depth&&byDesk()){
   split(x,y,384,685,8);split(384,685,x2,y2,7)
  }else split(x,y,x2,y2,8-depth);
  const path=new Path2D();path.moveTo(x,y);for(const pt of pts)path.lineTo(...pt);
  const width=[1,.52,.26][depth];
  for(const [w,alpha] of [[39,.033],[14,.085],[6,.24],[2.55,1]]){
   c.lineWidth=w*width;c.strokeStyle='rgba(255,255,255,'+alpha*width+')';c.stroke(path)
  }
  if(depth>=2)return;
  for(let i=0;i<(depth?2:7);i++){
   const [a,b]=pts[Math.floor(range(.07,.83)*pts.length)],len=range(85,269)/(1+depth);
   const dx=depth?Math.sign(x2-x):Math.random()>.5?1:-1;
   branch(a,b,clamp(a+dx*len*range(.32,1),22,742),b+len*range(.42,1.32),depth+1)
  }
 }
 c.globalCompositeOperation='lighter';
 branch(range(302,455),range(36,148),range(287,490),1028,0);
 c.globalCompositeOperation='source-over';U.uFork.value.needsUpdate=true
}
function strike(t=performance.now()*.001,bearing,meters){
 const strength=wx.mix.y,first=!storm.serial++;
 const looking=byDesk();
 const center=Math.atan2(2.3-p.x,3.3-p.y);
 const az=bearing??(looking?center+(storm.serial%2?-.165:.155)+range(-.042,.042):first?p.yaw+(p.z>2.4?range(-.23,.23):range(-.69,-.44)):range(-PI,PI));
 const distance=meters??(first?range(460,875):range(360,2040)-225*strength);
 const near=clamp(1-distance/2150);
 U.uStrike.value.set(Math.sin(az),.46,-Math.cos(az));
 drawBolt();
 storm.active={time:t,distance,az,near,power:(.61+.48*near)*(.75+.25*strength),echo:Math.random()<.55?range(.28,.55):0,offset:range(.146,.212)};
 storm.next=t+(looking?range(8.3,13.4)+(1-strength)*4:range(10,19)+(1-strength)*range(8,24));
 if(enabled&&audio&&audio.state==='running')playThunder(storm.active)
}
function updateStorm(){
 const t=performance.now()*.001;
 if(wx.mode!==2||!storm.on||document.hidden)return;
 const nearDesk=byDesk();
 if(nearDesk&&!storm.nearDesk)storm.next=Math.min(storm.next,t+3.3);
 storm.nearDesk=nearDesk;
 if(t>=storm.next&&wx.mix.y>.002)strike(t);
 const hit=storm.active;
 if(hit){
  const age=t-hit.time;
  const pulse=(x)=>x<0?0:Math.exp(-Math.max(0,x-.051)*10.9);
  const core=pulse(age)+hit.echo*pulse(age-hit.offset);
  U.uBolt.value=core*hit.power;
  U.uFlash.value=(core*.71+.29*Math.exp(-age*4.8))*hit.power;
  if(age>1.06){storm.active=null;U.uFlash.value=U.uBolt.value=0}
  redraw=true
 }
 if(storm.bus&&enabled){
  const b=storm.bus,now=audio.currentTime;
  if(now>b.end){b.output.disconnect();storm.bus=null;return}
  const room=p.z>-.21&&p.x>=0&&p.x<=8.1&&p.y>=0&&p.y<12.25;
  b.filter.frequency.setTargetAtTime(room?690+2510*breeze:5800,now,.1);
  b.output.gain.setTargetAtTime(room?.47+.29*breeze:.84,now,.095);
  b.pan.pan.setTargetAtTime(.65*Math.sin(b.az-p.yaw),now,.14)
 }
}

// The initial crack and later arrivals share a delay set by strike distance.
// Low resonances travel farther than the high-frequency tearing sound.
function stopThunder(){
 const b=storm.bus;if(!b)return;
 const now=audio.currentTime;
 b.output.gain.cancelScheduledValues(now);
 b.output.gain.setTargetAtTime(0,now,.021);
 for(const s of b.sources)s.stop(now+.1);
 storm.bus=null
}
function playThunder(hit){
 stopThunder();
 const ctx=audio,t=ctx.currentTime+hit.distance/343;
 const pan=ctx.createStereoPanner(),filter=ctx.createBiquadFilter(),output=ctx.createGain();
 const b=storm.bus={pan,output,filter,sources:[],az:hit.az,end:t+8,arrival:t};
 filter.type='lowpass';filter.Q.value=.38;filter.frequency.value=2000;output.gain.value=.63;
 pan.connect(filter).connect(output).connect(ctx.destination);
 if(!storm.noise){
  const buf=ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);
  for(let i=0;i<2;i++){
   const v=buf.getChannelData(i);
   for(let j=0;j<v.length;j++)v[j]=Math.random()*2-1
  }
  storm.noise=buf
 }
 function layer(offset,duration,freq,to,level,attack,resonance){
  const at=t+offset;
  const s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  s.buffer=storm.noise;s.loop=true;s.playbackRate.value=range(.83,1.16);
  f.type='bandpass';f.frequency.setValueAtTime(freq,at);f.frequency.exponentialRampToValueAtTime(to,at+duration);
  f.Q.value=resonance;
  const v=level*hit.power*1.66;
  g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(v,at+attack);
  g.gain.exponentialRampToValueAtTime(v*.31,at+duration*.39);
  g.gain.exponentialRampToValueAtTime(.0001,at+duration);
  s.connect(f).connect(g).connect(pan);
  s.start(at,range(0,2.6));s.stop(at+duration+.02);b.sources.push(s)
 }
 const k=hit.near;
 layer(0,.23,680+2350*k,212,.18*k*k+.009,.002,.7);
 layer(.013,.96,398+392*k,64,.29*k+.09,.009,.62);
 layer(.021,2.6,143,40,1.03,.045,.82);
 layer(.057,4.75,83,32,1.03,.162,1.05);
 // Delayed reflections from the street and lower, rolling secondary peaks.
 for(const t0 of [.085,.175,.32]){
  layer(t0*range(.8,1.25),.41,490+720*k,122,.24*k*Math.exp(-t0*4),.012,1.12)
 }
 layer(range(.55,1.03),2.63,115,41,.66,.115,.69);
 layer(range(1.65,2.21),3.6,84,36,.53,.245,.73);
 for(let i=0;i<11;i++){
  const at=range(.055,.29)+i*range(.165,.33);
  layer(at,range(1.25,3.78),range(79,254),range(35,75),range(.22,.55)*Math.exp(-at*.52),range(.026,.28),range(.62,1.55))
 }
}
