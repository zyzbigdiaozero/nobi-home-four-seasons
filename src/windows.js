// Sash dimensions match the openings exported from wall() in the Blender model.
// x,y = opening centre; alongY=1 for side walls; heights are absolute.
const windows3D=[
 ['parlor','会客厅南窗',2,0,0,1.85,1,2],
 ['toiletWin','卫生间窗',8,3.52,1,.81,.94,2],
 ['washWin','盥洗间窗',8,4.882,1,.801,1.165,1.987],
 ['bathWin','浴室窗',8,7.23,1,1.12,.99,2],
 ['kitchenWin','厨房侧窗',7,10.06,1,1.44,.97,2],
 ['sinkWin','水槽窗',3.36,12.2,0,2.13,1,2],
 ['deskWin','书桌窗',2.3,3.3,0,1.88,3.74,4.92],
 ['landingW','走廊西窗',0,7.76,1,.74,3.8,4.88],
 ['bedEast','房间侧窗',4,4.82,1,.98,3.79,4.88],
 ['landingN','走廊北窗',2.48,8.3,0,1.25,3.79,4.88],
 ['stairsWin','楼梯窗',5.1,6.65,1,1,3.52,4.62],
 ['vent','玄关气窗',5.02,0,0,1.36,1.945,2.245,'tilt'],
 ['sideLight','玄关侧窗',5.495,0,0,.4,-.195,1.885,'swing']
].map(([id,label,x,y,alongY,w,b,h,type='slide'])=>({id,label,x,y,alongY,w,b,h,type,isWindow:true,value:0,goal:0,sashes:[],side:1,aim:1}));
let breeze=0;
function createWindows(){
 for(const w of windows3D){
  for(const side of w.type==='slide'?[-1,1]:[1]){
   const g=new T.Group();
   g.name=w.label+(side===1?' · A':' · B');
   const pivot=new V(w.x,w.h,-w.y);
   if(w.type==='swing')pivot.x+=w.w*.5;
   g.position.copy(pivot);world.add(g);
   w.sashes.push({side,g,pivot,count:0,glass:0})
  }
 }
}
// Separate complete triangular faces from batched architecture. Share the
// original vertex buffers so material, frame and glazing stay registered.
function splitWindows(name,geo,glass){
 if(!/^(11|21):/.test(name))return;
 const v=geo.attributes.position.array,ids=geo.index.array,base=[],batches=new Map();
 for(let j=0;j<ids.length;j+=3){
  let sash=null;
  for(const w of windows3D){
   const slide=w.type==='slide';
   const at=ids[j]*3;
   let side=w.alongY?w.x-v[at]:-v[at+2]-w.y;
   if(Math.abs(side)>.051)continue;
   const orient=side>0?1:-1;
   let fits=true;
   for(let k=j;k<j+3;k++){
    const i=ids[k]*3,x=v[i]-w.x,y=-v[i+2]-w.y,z=v[i+1];
    const u=w.alongY?y:x,d=w.alongY?-x:y;
    if(slide){
     if(z<w.b-.002||z>w.h+.002||orient*d<.0005||orient*d>.05||u*orient<-.003||u*orient>w.w*.5+.003){fits=false;break}
    }else if(w.type==='tilt'){
     if(z<1.92||z>2.27||Math.abs(d)>.037||Math.abs(u)>.681){fits=false;break}
    }else if(z<-.196||z>1.903||Math.abs(d)>.037||Math.abs(u)>.209){fits=false;break}
   }
   if(fits){sash=w.sashes[slide&&orient===1?1:0];break}
  }
  if(sash&&!batches.has(sash))batches.set(sash,[]);
  (sash?batches.get(sash):base).push(ids[j],ids[j+1],ids[j+2])
 }
 for(const [s,tri] of batches){
  const part=new T.BufferGeometry();
  for(const key in geo.attributes)part.setAttribute(key,geo.attributes[key]);
  part.setIndex(tri);
  const obj=new T.Mesh(part,glass?glassMat:worldMat);
  if(glass)obj.layers.set(1);
  obj.position.copy(s.pivot).negate();s.g.add(obj);
  s.count+=tri.length/3;if(glass)s.glass+=tri.length/3
 }
 if(batches.size)geo.setIndex(base)
}
function pickWindow(dir,loose){
 let best=null,score=Infinity;
 for(const w of windows3D){
  const dx=w.x-p.x,dy=w.y-p.y,den=w.alongY?dir.x:-dir.z;
  if(Math.abs(den)<.11)continue;
  const t=(w.alongY?dx:dy)/den;
  if(t<.03||t>2.48)continue;
  const along=w.alongY?-t*dir.z-dy:t*dir.x-dx,h=camera.position.y+dir.y*t;
  const padding=loose?.09:.01;
  if(Math.abs(along)>w.w*.5+padding||h<w.b-padding||h>w.h+padding)continue;
  const u=Math.max(0,t-.136/Math.abs(den));
  if(blocked(p.x+dir.x*u,p.y-dir.z*u))continue;
  const rank=t+(Math.abs(along)>w.w*.5||h<w.b||h>w.h?.29:0);
  if(rank<score){best=w;score=rank;w.aim=along<0?-1:1}
 }
 return best?{w:best,t:score}:null
}
function toggleWindow(w){
 if(!w.goal&&!w.value)w.side=w.aim;
 w.goal=1-w.goal;
 note(.81,.72,0,.115,.38,'noise');note(366,134,0,.034,.077,'triangle');
 redraw=true
}
function updateWindows(dt){
 breeze=0;
 for(const w of windows3D){
  if(w.value!==w.goal){
   w.value=clamp(w.value+Math.sign(w.goal-w.value)*dt*1.58);
   const f=w.value*w.value*(3-2*w.value);
   for(const s of w.sashes){
    if(w.type==='tilt')s.g.rotation.x=-f*.81;
    else if(w.type==='swing')s.g.rotation.y=1.12*f;
    else{
     const delta=w.side===s.side?-s.side*(w.w*.5-.038)*f:0;
     s.g.position.copy(s.pivot);
     if(w.alongY)s.g.position.z-=delta;else s.g.position.x+=delta
    }
   }
   if(w.value===w.goal)note(119,65,0,.044,.085);
   reflectionKey='';dirty=true;redraw=true
  }
  if(w.value>0){
   const d=Math.hypot(p.x-w.x,p.y-w.y,p.z+1.46-(w.b+w.h)*.5);
   breeze=Math.max(breeze,w.value*(1-smooth(.24,2.95,d)))
  }
 }
}
// Re-space the furniture around the tea table without changing its contents.
function livingSpace(pos){
 const inY=[.08,.334,1.1,1.358,1.922,2.167,2.814,3.22];
 const outY=[.08,.211,.942,1.422,1.868,2.346,2.854,3.22];
 for(let j=0;j<pos.length;j+=3){
  const y=-pos[j+2];
  if(pos[j+1]<.0225||pos[j]<.63||pos[j]>2.74)continue;
  for(let i=1;i<inY.length;i++)if(y<=inY[i]){
   pos[j+2]=-mix(outY[i-1],outY[i],clamp((y-inY[i-1])/(inY[i]-inY[i-1])));break
  }
 }
}
function byDesk(){return p.z>2.8&&p.x>1.05&&p.x<3.95&&p.y>3.34&&p.y<5.52}
function deskVisit(){
 auto(false);setLight(1200);
 if(!enabled)audioToggle();
 selectWeather(2);
 if(!storm.on)$('storm').click();else armStorm(2,true);
 warp(places[2][1],2);
 storm.next=performance.now()*.001+3.1;
}
