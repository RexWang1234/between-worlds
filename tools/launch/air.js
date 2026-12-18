import * as T from 'three/webgpu'
const {sin,cos,PI}=Math
function drift(scene,night){
 let n=15471
 const rnd=()=>((n=(n*16807)%2147483647)/2147483647)
 const root=new T.Group()
 scene.add(root)
 const path=new T.Shape()
 const profile=[[0,-.96],[-.055,-.17],[-.59,-.32],[-.52,-.1],[-.94,.31],[-.51,.24],[-.64,.64],[-.31,.47],[-.29,.72],[-.13,.55],[0,1.25]]
 profile.concat(profile.slice(0,-1).reverse().map(([x,y])=>[-x,y])).forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y))
 const leaf=new T.ShapeGeometry(path)
 const xyz=leaf.getAttribute('position')
 for(let i=0;i<xyz.count;i++)xyz.setZ(i,.34*xyz.getX(i)**2+.1*xyz.getY(i)**3)
 leaf.computeVertexNormals()
 const count=night?260:144, pos=[],temp=new T.Object3D()
 const pieces=new T.InstancedMesh(night?new T.BoxGeometry(1.7,.45,.12):leaf,new T.MeshBasicMaterial({side:T.DoubleSide}),count)
 pieces.frustumCulled=false
 root.add(pieces)
 for(let i=0;i<count;i++){
  pieces.setColorAt(i,new T.Color((night?[0x21d9ff,0xeafaff,0xff2a87,0xcc4bfa]:[0xff9c26,0xff4e0a,0xc11d08,0xffcd56])[i%4]).multiplyScalar(night?1.8:1))
  pos.push([rnd()*12-6,rnd()*5-1,rnd()*13-10,rnd(),rnd()*6.28])
 }
 const spark=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:night?0x9ffbff:0xffedba,transparent:true,opacity:0.75,depthWrite:false,blending:T.AdditiveBlending}),240)
 root.add(spark)
 const mote=Array.from({length:240},()=>[rnd()*15-7.5,rnd()*6-1,rnd()*10-6,rnd()])
 const back=new T.DirectionalLight(night?0x34ffff:0xffc477,1.65)
 root.add(back,back.target)
 return {root,animate(t,[x,y,z]){
  root.position.set(x,y,z)
  back.position.set(-3,2,-5)
  for(let i=0;i<pos.length;i++){
   const [a,b,c,u,seed]=pos[i], v=t*(1+u)
   const k=night?.007+.022*u**2:.016+.075*u**2
   const dx=(a+30+1.03*v)%12-6
   temp.position.set(dx,b+.38*sin(v+seed)-.32*v,c+.45*sin(1.85*v+seed))
   temp.rotation.set(seed+v*3.8,seed+v*2.91,v+seed*.9)
   const space=temp.position.length()
   temp.scale.setScalar(k*Math.min(1,Math.max(0,(space-.79)/.62)))
   temp.updateMatrix();pieces.setMatrixAt(i,temp.matrix)
  }
  for(let i=0;i<mote.length;i++){
   const [a,b,c,u]=mote[i]
   temp.position.set(a+t*(.48+u),b+.3*cos(3*u*t+i)+.12*t,c+.42*sin(.42*t+i))
   temp.scale.setScalar(.002+.008*u*(.5+.5*cos(u*2*t+i)))
   temp.updateMatrix();spark.setMatrixAt(i,temp.matrix)
  }
  spark.instanceMatrix.needsUpdate=true;pieces.instanceMatrix.needsUpdate=true
 }}
}
const skies=new Map()
export function atmosphere(scene,night,time,at){
 if(!skies.has(scene))skies.set(scene,drift(scene,night))
 const air=skies.get(scene)
 air.root.visible=!!at
 if(at)air.animate(time,at)
}
