// Upstairs linen cupboard. The hall panel slides along the outside face of
// the jamb. The same bedding is visible through the bedroom sliding doors.
function removeOldLinen(geo){
 const pos=geo.attributes.position.array,idx=geo.index.array,keep=[];
 for(let j=0;j<idx.length;j+=3){
  let linen=true;
  for(let k=0;k<3;k++){
   const i=idx[j+k]*3,x=pos[i],z=pos[i+1],y=-pos[i+2];
   if(x<.129||x>.917||y<4.35||y>6.24||z<2.899||z>4.08){linen=false;break}
  }
  if(!linen)keep.push(idx[j],idx[j+1],idx[j+2])
 }
 geo.setIndex(keep)
}
function furnishCupboard(){
 let xyz=[],rgb=[],ix=[],normal=[];
 // Coordinates use the Blender floor plan, with heights relative to 2F.
 function add(g,hex,mat,x,y,z){
  const a=g.attributes.position,b=g.attributes.normal,base=xyz.length/3;
  for(let i=0;i<a.count;i++){
   xyz.push(a.getX(i)+x,a.getY(i)+z+2.88,a.getZ(i)-y);
   normal.push(b.getX(i),b.getY(i),b.getZ(i));
   rgb.push((hex>>16)/255,((hex>>8)&255)/255,(hex&255)/255,mat)
  }
  for(const i of g.index.array)ix.push(base+i);
  g.dispose()
 }
 function finish(label,door){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  g.setAttribute('tint',new T.Float32BufferAttribute(rgb,4));g.setIndex(ix);g.computeBoundingSphere();
  const o=new T.Mesh(g,worldMat);o.name=label;
  if(door){
   o.position.set(-door.x,-door.z,door.y);
   o.userData.door=door;door.pivot.add(o);door.leaves.push(o);interactive.push(o)
  }else world.add(o);
  xyz=[];rgb=[];ix=[];normal=[]
 }
 function block(x,y,z,w,d,h,color,mat=1,r=0){
  if(!r){add(new T.BoxGeometry(w,h,d),color,mat,x,y,z);return}
  // Place extra vertices just on the fillets, leaving the flat faces cheap.
  const g=new T.BoxGeometry(w,h,d,7,7,7),a=g.attributes.position,n=g.attributes.normal;
  const radii=[w*.5,h*.5,d*.5];
  r=Math.min(r,...radii);
  for(let i=0;i<a.count;i++){
   const u=new V().fromBufferAttribute(a,i),v=new V();
   for(let j=0;j<3;j++){
    const k=u.getComponent(j),m=radii[j];
    v.setComponent(j,Math.sign(k)*(m-r));
    u.setComponent(j,Math.sign(k)*clamp((Math.abs(k)/m*7-1)/6))
   }
   u.normalize();v.addScaledVector(u,r);a.setXYZ(i,v.x,v.y,v.z);n.setXYZ(i,u.x,u.y,u.z)
  }
  add(g,color,mat,x,y,z)
 }
 // Pinched seams and a gently crowned surface for the pillow and folded quilts.
 function linen(x,y,z,w,d,h,color,edge,pillow=false,pattern=6){
  const N=64,M=28,verts=[],faces=[],lip=[];
  const pow=(q,e)=>Math.sign(q)*Math.pow(Math.abs(q),e);
  for(let row=0;row<=M;row++){
   const b=(row/M-.5)*Math.PI,flat=(row===0||row===M)?0:pow(Math.cos(b),pillow?.56:.36);
   for(let i=0;i<N;i++){
    const a=tau*i/N;
    const u=pow(Math.cos(a),pillow?.46:.225),v=pow(Math.sin(a),pillow?.48:.21);
    const wave=(Math.sin(u*7.5+v*2.3)+.63*Math.sin(v*11-u*4.6))*flat*flat;
    const X=w*.5*flat*u,Z=d*.5*flat*v;
    const Y=h*.5*pow(Math.sin(b),pillow?.78:.5)*(1+.037*wave)+.003*wave;
    verts.push(X,Y,Z);
    if(row===M/2)lip.push(new V(X,Y,Z));
    if(row<M){const a0=row*N+i,a1=row*N+(i+1)%N;faces.push(a0,a0+N,a1,a1,a0+N,a1+N)}
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(faces);g.computeVertexNormals();
  for(let i=0;i<N;i++){g.attributes.normal.setXYZ(i,0,-1,0);g.attributes.normal.setXYZ(M*N+i,0,1,0)}
  add(g,color,pattern,x,y,z);
  add(new T.TubeGeometry(new T.CatmullRomCurve3(lip,true),96,pillow?.003:.004,6,true),edge,6,x,y,z)
 }
 const walnut=0x78442d,cedar=0xae6941,trim=0xd19a64,brass=0xc39654;
 // Panel frame, vertical boards, shallow blackened-bronze finger pull.
 const cx=.54,cy=7.432;
 block(cx,cy,1.015,.84,.044,2.014,0x77432c,1,.006);
 for(let j=0;j<7;j++)block(.232+j*.1027,cy+.023,1.015,.101,.008,1.882,[0xbe8050,0xb8794b,0xc08556,0xb57a4b][j%4],14,.002);
 for(const x of [.147, .933])block(x,cy+.025,1.015,.054,.028,2.014,walnut,14,.003);
 for(const z of [.049,.725,1.986])block(cx,cy+.026,z,.733,.026,.058,0x925531,1,.003);
 for(const z of [.914,1.111])block(.211,cy+.033,z,.066,.012,.009,brass,8,.003);
 block(.211,cy+.031,1.012,.063,.008,.197,0x3b261e,8,.004);
 block(.211,cy+.035,1.012,.04,.005,.165,0x221c1b,8,.002);
 for(const x of [.186,.236])block(x,cy+.037,1.012,.006,.009,.199,brass,8,.003);
 finish('走廊储物间 · 竖拼移门与嵌入式拉手',doors.store);
 // Fixed rail, front shelf edge and light behind the upper lip.
 block(.97,7.427,2.064,1.76,.128,.072,walnut,1,.005);
 block(.97,7.486,2.063,1.743,.013,.022,cedar);
 block(.97,7.438,.007,1.74,.058,.012,0x66412b);
 block(.515,6.934,.86,.85,.192,.06,0xb07147);
 block(.515,7.027,.854,.843,.029,.077,0x9c603b,1,.006);
 block(.515,7.042,.867,.821,.004,.009,trim);
 for(const x of [.107,.922])block(x,6.555,.801,.033,.943,.057,walnut,1,.004);
 block(.515,6.795,1.928,.81,.08,.063,walnut,1,.005);
 block(.515,6.794,1.894,.68,.034,.007,0xffeaba,10);
 // Ivory shikibuton, blue-green patterned kakebuton and piped pillow.
 linen(.518,5.54,.964,.771,2.24,.148,0xe8d4b5,0xbb9678);
 linen(.518,5.29,1.109,.748,1.65,.157,0x419794,0x97d5bf,false,15);
 linen(.518,5.981,1.173,.73,.243,.071,0xffecd0,0xfff0d5);
 linen(.507,6.373,1.128,.576,.344,.187,0xf3e5cb,0x69aaa3,true);
 // Lower linen stack and a pair of lidded woven storage cases.
 for(let j=0;j<3;j++)linen(.503+(j===1?.012:0),5.43,.119+.181*j,.705,1.36,.187,[0x92bfc0,0xf0d4aa,0xdc8076][j],0xf6deb8);
 for(let i=0;i<2;i++){
  const x=.319+i*.39;
  block(x,6.568,.196,.356,.619,.361,i?0xc99058:0xd8ab76,16,.021);
  block(x,6.568,.39,.372,.642,.055,i?0x8c5433:0xa16b42,1,.011);
  block(x,6.568,.415,.346,.62,.015,0xdcb383,16,.007);
  block(x,6.88,.245,.16,.009,.069,0x845238,1,.004);
  block(x,6.886,.245,.143,.006,.055,0xf2dfb5,2,.002);
  block(x,6.89,.245,.08,.004,.012,i?0xad5950:0x40817a,6);
  block(x,6.887,.142,.13,.024,.032,0x683f2b,1,.01);
  for(const s of [-1,1])add(new T.SphereGeometry(.007,8,6),brass,8,x+s*.052,6.9,.142)
 }
 finish('二层押入 · 被褥、包边、枕头与藤编收纳箱')
}
