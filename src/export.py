"""Blender 5.3, run with -b 野比大雄的家_夏日街景.blend -P export.py"""
import bpy, os, json, numpy as np, gzip, struct
from collections import defaultdict
from mathutils import Vector, Matrix
s=next(s for s in bpy.data.scenes if s.name.startswith("07 "))
bpy.context.window.scene=s
dg=bpy.context.evaluated_depsgraph_get()
root=os.path.dirname(__file__)
mats=list(bpy.data.materials)
palette={m.name:i for i,m in enumerate(mats)}
batches=defaultdict(list)
def arr(data,prop,dim,dtype):
 a=np.empty(len(data)*dim,dtype=dtype)
 data.foreach_get(prop,a)
 return a.reshape((-1,dim)) if dim>1 else a
def export(o,cat):
 name=o.name
 if o.type not in {'MESH','FONT'} or o.hide_render:return
 tree=name.startswith('庭木')
 if cat==78 and (abs(o.location.x-3)>24 or o.location.y>26 or o.location.y<-20):return
 if cat==78 and tree and o.location.y>18:return
 # retain bevels on the furniture, use the original surfaces for architecture
 apply=o.type=='FONT' or (cat in [13,14,15,16,17,22,23,24] and o.type=='MESH' and len(o.data.vertices)<370 and o.modifiers and not name.startswith(('引户','木构')))
 if apply:o=o.evaluated_get(dg)
 mesh=o.to_mesh() if o.type=='FONT' else o.data
 if not mesh or not len(mesh.polygons):return
 mesh.calc_loop_triangles();tri=mesh.loop_triangles
 xyz=arr(mesh.vertices,'co',3,'f')
 idx=arr(tri,'vertices',3,'i')
 mi=arr(tri,'material_index',1,'i')
 ma=np.array([palette[sl.material.name] if sl.material else palette['白'] for sl in o.material_slots],np.uint8)[mi]
 nor=arr(tri,'normal',3,'f')
 smooth=arr(tri,'use_smooth',1,'?')
 vn=arr(mesh.vertices,'normal',3,'f')
 mat=o.matrix_world.copy()
 vi=idx[:,0];parts=np.full(len(vi),'',dtype='<U16')
 if name.startswith('开门'):
  k=round(mat.translation.x,1)
  parts[:]={4:'living',6:'toilet',7:'back',2.1:'nobita',.2:'store',.1:'store'}[k]
  if k==2.1:mat=Matrix.Translation(mat.translation)
 if name.startswith('引户'):
  tag={4:'tatami',6:'wash',7.17:'bath',1:'closet',2.96:'bedding'}[round(mat.translation.x,2)]
  # Moving panel exported in closed pose. Bath opens at left so the vanity stays clear.
  half=vi>=len(xyz)//2
  if tag=='bath':
   parts[~half]=tag
   xyz[len(xyz)//2:,0]+=.725
  else:
   parts[half]=tag
   xyz[len(xyz)//2:,0]+={'tatami':.905,'wash':.725}.get(tag,0)
 if name.startswith('玄关 · 朱漆'):
  parts[vi>=17*8]='front'
 if name.startswith('餐厅 · 半开'):
  parts[:]='kitchen';xyz[:,0]+=.87
 if name in ('木构 · 墙身.001','木构 · 墙身.010'):
  centers=xyz.reshape(-1,8,3).mean(axis=1)[vi//8]
  for center,tag in ([(1.62,'west'),(6.28,'deck')] if name.endswith('001') else [(1.98,'dining')]):
   parts[(abs(centers[:,1]-.025)<.001)&(centers[:,0]>=center-.01)&(centers[:,0]<center+.96)]=tag
 if name.startswith('庭院储物间'):
  xyz[:8,1]=.53+xyz[:8,1]*.04
  parts[(vi>=112)&(vi<216)]='shed'
 if tree:
  # two triangles per folded leaf, retain branch faces, thin out distant trees
  leaf=arr(tri,'polygon_index',1,'i')
  nt=arr(mesh.polygons,'loop_total',1,'i')
  a=np.where(nt[leaf]==3)[0]
  if len(a)%4==0:
   u=a.reshape((-1,4))
   pick=u[::(2 if cat==74 else 4 if cat==73 else 8)]
   for i in [0,1]:
    ids=pick[:,i]
    idx[ids,2]=idx[pick[:,i+2],0]
    nor[ids]=nor[pick[:,0]]
   inc=np.ones(len(idx),bool);inc[a]=False;inc[pick[:,:2]]=True
   idx,parts,ma,smooth,nor=[v[inc] for v in [idx,parts,ma,smooth,nor]]
 if cat==78 and not tree:
  # distant back streets don't need hand rails, knobs or thread-sized trim
  size=np.ptp(xyz[idx],axis=1).max(1)
  ok=size>.27
  idx,parts,ma,smooth,nor=[v[ok] for v in [idx,parts,ma,smooth,nor]]
 rot=np.array(mat.to_3x3(),dtype='f')
 xyz=xyz@rot.T+np.array(mat.translation,dtype='f')
 n=np.where(smooth[:,None,None],vn[idx],nor[:,None,:])@np.linalg.inv(rot)
 n/=np.maximum(np.linalg.norm(n,axis=2,keepdims=True),1e-7)
 # Blender Z up to Three Y up
 pos=xyz[idx][:,:,[0,2,1]];pos[:,:,2]*=-1
 n=n[:,:,[0,2,1]];n[:,:,2]*=-1
 # Avoid coplanar duplicated faces on the front door
 if name.startswith('玄关 · 朱漆'):pos[parts=='front',:,2]+=.006
 glass=ma==palette['玻璃']
 loc=o.matrix_world.translation
 key=str(cat)
 if cat in [73,74,78,76,75] or tree:key+=':'+str(round(loc.x/6))+':'+str(round(loc.y/6))
 if cat in (11,21):key+=':'+str(round(loc.x/3))+':'+str(round(loc.y/4))
 if cat==36:
  take=np.arange(len(idx))%3==0;pos,ma,n,glass,parts=[v[take] for v in [pos,ma,n,glass,parts]]
 for part in np.unique(parts):
  for g in [False,True]:
   ids=(parts==part)&(glass==g)
   if ids.any():batches[(key if not part else 'door',str(part),g)].append((pos[ids],n[ids],ma[ids]))
 if o.type=='FONT':o.to_mesh_clear()
for c in s.collection.children:
 for o in c.objects:export(o,int(c.name[:2]))
metadata={'palette':[[m.name,*[round(v,5) for v in m.diffuse_color[:3]]] for m in mats], 'groups':[]}
binary=bytearray()
for (name,door,glass),chunks in batches.items():
 p,n,m=(np.concatenate(col) for col in zip(*chunks))
 p=p.reshape(-1,3)
 low=p.min(0);scale=np.maximum(.01,np.ptp(p,0))/65535
 data=np.empty((len(p),10),dtype='u1')
 data[:,:6]=np.clip(np.rint((p-low)/scale),0,65535).astype('<u2').view('u1')
 data[:,6:9]=np.rint(n.reshape(-1,3)*127).astype('i1').view('u1')
 data[:,9]=m.repeat(3)
 records,indices=np.unique(data.view('V10').ravel(),return_inverse=True)
 count=len(records)
 binary.extend(records.tobytes())
 binary.extend(indices.astype('<u2' if count<=65535 else '<u4').tobytes())
 metadata['groups'].append([name,door,glass,count,len(p),low.tolist(),scale.tolist()])
header=json.dumps(metadata,ensure_ascii=False,separators=(',',':')).encode()
with gzip.open(os.path.join(root,'home.gz'),'wb',compresslevel=6) as f:
 f.write(struct.pack('<I',len(header)));f.write(header);f.write(binary)
print('Triangle count',sum(g[4] for g in metadata['groups'])//3,'buffers',len(batches),'bytes',len(binary))
print('Door groups',[(g[1],g[3],g[5]) for g in metadata['groups'] if g[1]])
