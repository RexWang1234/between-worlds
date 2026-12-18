import * as T from 'three/webgpu'
import {atmosphere} from './air.js'
import {pass,uniform,vec3,vec4,uv,smoothstep,float} from 'three/tsl'
import {dof} from 'three/addons/tsl/display/DepthOfFieldNode.js'
import {bloom} from 'three/addons/tsl/display/BloomNode.js'
import {cityView} from '/src/city-view.ts'
import {CityGame,neutral} from '/src/city-game.ts'

const W=innerWidth,H=innerHeight, pi=Math.PI, {sin,cos,min,max,abs,pow}=Math
const V=(x,y,z)=>new T.Vector3(x,y,z)
const mix=(a,b,t)=>a+(b-a)*t, clamp=t=>max(0,min(1,t)),sm=t=>(t=clamp(t),t*t*(3-2*t))
const out=document.querySelector('canvas'), film=document.createElement('canvas'),g=new CityGame()
out.width=W;out.height=H
const c=out.getContext('2d',{alpha:false})
const params=new URLSearchParams(location.search)
const view=await cityView(film,g,true)
let shot={},frame=0, tick=0, cues=[],focus=5,iris=0
const pipelines=new Map()
function process(renderer,scene,camera,blur) {
  const pp=new T.RenderPipeline(renderer)
  const main=pass(scene,camera)
  const img=main.getTextureNode()
  const focal=uniform(4),width=uniform(3),radius=uniform(1)
  const focus=blur?dof(img,main.getViewZNode(),focal,width,radius):img
  const light=bloom(focus,0.3,0.31,0.61)
  const tint=uniform(V(1,1,1))
  const gr=uniform(1.0)
  let a=uv().sub(0.5).mul(vec3(1.1,0.92,1).xy).length()
  const vig=float(1).sub(smoothstep(0.17,0.73,a).mul(0.49))
  const raw=focus.rgb.add(light.rgb).mul(tint).max(0.0001)
  pp.outputNode=vec4(raw.pow(gr).mul(vig).add(vec3(0.002,0.003,0.006)),1)
  return {pp,light,focal,width,radius,tint,gr}
}
g.capture=({renderer,district,camera,actors,moving})=>{
  const scene=district.scene,night=g.night
  atmosphere(scene,night,frame/30,shot.wind)
  if(shot.cinema){
    scene.fog.near=night?10:11;scene.fog.far=night?59:72
    scene.fog.color.set(night?0x104160:0xe5c398)
  }else scene.fog.color.set(night?0x12485e:0xe5d5b5)
  if(shot.empty)actors.forEach(a=>a.root.visible=false)
  if(shot.pre)shot.pre({scene,camera,actors,moving,night})
  if(params.has('flat'))return renderer.render(scene,camera)
  const key=Number(night)+2*Number(iris>0)
  if(!pipelines.has(key))pipelines.set(key,process(renderer,scene,camera,iris>0))
  const p=pipelines.get(key)
  p.focal.value=focus;p.width.value=shot.depth||3;p.radius.value=iris*H/1080
  p.light.strength.value=shot.glow??(night?0.40:0.22)
  p.light.threshold.value=night?0.39:0.64
  p.tint.value.set(...(night?[0.94,1.045,1.12]:[1.125,1.016,0.934]))
  p.gr.value=night?1.06:1.105
  p.pp.render()
}
g.lensTrack=cam=>{
  if(!shot.cam)return
  const [eye,at,fov,roll=0]=shot.cam
  cam.position.set(...eye);cam.lookAt(...at);cam.fov=fov
  cam.rotateZ(roll)
  focus=shot.focus??cam.position.distanceTo(V(...at))
}
g.cue=(id,p)=>{cues.push([frame,id]);view.cue(id,p)}
function begin(night=false,spot=3,at=null,yaw=Math.PI,practice=true){
 g.tech=g.night=night;g.street.practice=practice;g.travel(spot)
 if(at)g.player.reset(...at,night)
 g.player.gait.reset(yaw);g.zoom=1;g.lens='B';g.time=4;g.actionTime+=0.01;g.clean=true
 tick=0;shot={};iris=0
}
function stepTo(n,control=()=>({})){
 for(;tick<Math.round(n);tick++)g.step(1/120,{...neutral(),...control(tick)})
}
function draw(dt=1/30){
  iris=shot.iris||0;view.draw(dt,false)
  c.drawImage(film,0,0,W,H)
}
async function save(file,data){
 const body=data||await new Promise(resolve=>out.toBlob(resolve,'image/jpeg',0.969))
 const r=await fetch('/film/'+file+(data?'.json':'.jpg'),{method:'POST',headers:{'x-camera':window.key},body})
 if(!r.ok)throw Error(file+' '+r.status)
}
window.startFilm=true


const combat=i=>({z:i<92?-1:0,run:i<92,airCut:i===92,jump:i===120,attack:i>=120&&i<180||i>=250&&i<380,drop:i===170,swap:i===250,pierce:i===268})
const bridge=[0,12.5]
const east=[39,8.8]
function ramp(f,keys){
 for(let i=1;i<keys.length;i++){
 const [a,v]=keys[i-1],[b,w]=keys[i]
 if(f<=b)return mix(v,w,(f-a)/(b-a))
 }
 return keys.at(-1)[1]
}
const plan={
 edge:[0,48,()=>begin(false,0,bridge),u=>{
   stepTo(48+u*127)
   const a=-1.23+.88*u, dist=1.67+u*.65
   shot={cinema:true,wind:[0,1.67,12.5],cam:[[sin(a)*dist,1.84+.44*u,12.5+cos(a)*dist],[-.1,2.06+.3*u,12.44],24+3*u,.05-u*.06],iris:12,depth:1.8,glow:.19}
 }],
 jade:[48,106,()=>begin(false,0,bridge),bridgeShot],
 neon:[86,144,()=>begin(true,0,bridge),bridgeShot],
 bolt:[144,192,()=>begin(true,21),u=>{
    stepTo(8+u*137,i=>({run:true,z:i<110?-1:0,attack:i>=98}))
    const {x,y,z}=g.player.position
    const a=1.04+.98*u
    shot={cinema:true,wind:[39,0,5],cam:[[x+2.52*sin(a),y+.56+u*.86,z+2.52*cos(a)],[x,y+.95+u*.34,z-.22],44-13*u,-.05+.08*u],iris:6.5,depth:3.1}
 }],
 roofs:[192,288,()=>begin(true,17),u=>{
   stepTo(1+u*375,i=>({z:-1,x:i>=174&&i<233?-1:0,run:true,jump:[0,35,180,216].includes(i),dash:i===200,swap:i===240}))
   g.zoom=1.3+.11*sin(u*pi)+.39*sm((u-.40)/.54)
 }],
 river:[288,384,()=>begin(false,2),u=>{
   stepTo(ramp(frame,[[288,10],[312,106],[336,144],[344,165],[384,323]]),i=>({z:-1,run:true,skill:i>=106&&i<244,jump:[58,106,270,300].includes(i),dash:i===80,swap:i===144}))
   g.zoom=1.27+.3*pow(sin(pi*u),2)
 }],
 wall:[384,432,()=>begin(true,23),u=>{
   stepTo(8+u*161,i=>({z:i<65?-1:0,x:i<65?1:0,jump:i===0||i===65,run:true}))
   g.zoom=1.51
 }],
 raid:[432,480,()=>begin(true,22),u=>{
    stepTo(121+u*164.5,i=>({z:i<157?-1:0,run:i<157,airCut:i===146,pierce:i===180,drop:i===222}))
    g.zoom=1.53
 }],
 guardian:[480,528,()=>begin(false,3),u=>{
   stepTo(7+u*62)
   const a=-.5+.6*u
   const d=mix(6.9,3.10,1-pow(1-u,2))
   shot={cinema:true,wind:[0,.75,0],cam:[[sin(a)*d,.52+u*.99,cos(a)*d],[0,1.55+u*.24,0],34-4*u,.072*(u-.78)],iris:8.1,depth:3.6,empty:true}
 }],
 rush:[528,576,()=>begin(false,3),u=>{
    stepTo(1+u*59,combat)
    const {x,y,z}=g.player.position
    const a=-1.37+u*1.49
    shot={cinema:true,wind:[0,.4,3],cam:[[x+sin(a)*3.4,y+.34+1.87*u,z+cos(a)*3.4],[x,y+.93,z-.52],37+8*u,.08*sin(pi*u)],iris:5.6,depth:3.9}
 }],
 duel:[576,768,()=>begin(false,3),u=>{
    stepTo(ramp(frame,[[576,60],[600,110],[612,132],[628,163],[648,192],[671,249],[672,251],[683,260],[702,296],[716,324],[731,354],[744,382],[768,462]]),combat)
    g.zoom=1.36+.20*sin(u*pi)+.04*cos(u*pi*4)
 }],
 gold:[768,864,()=>begin(false,6,[-11.35,-20.1],0),u=>end(u,false)],
 blue:[768,864,()=>begin(true,6,[-11.35,-20.1],0),u=>end(u,true)]
}
function bridgeShot(){
 const t=clamp((frame-48)/96)
 stepTo(170+175*t)
 const a=.63-1.02*t
 const d=3+5.9*sm(t)
 shot={cinema:true,wind:[0,1.7,12.5],cam:[[d*sin(a),2.26+3.38*t*t,12.5+d*cos(a)],[0,2.25+.12*t,12.4],41+3*t,.01-.02*t],iris:5.4-4*t,depth:6+29*t}
}
function end(u,night){
 stepTo(75+u*159)
 const dir=night?-1:1
 const d=2.31+.29*sm(u)
 const a=dir*(1.24-.16*u)
 shot={cinema:true,wind:[-11.35,7,-20.1],cam:[[-11.35+d*sin(a),7.94+.05*u,-20.1-d*cos(a)],[-11.35,8.035,-20.1-.695],35],iris:8.8,depth:3.2,focus:d}
}
const pad=f=>String(f).padStart(4,'0')
window.film=async(names='all',preview=0)=>{
 const output={}
 const start=performance.now()
 for(const name of names==='all'?Object.keys(plan):names.split(' ')){
  const [from,to,init,set]=plan[name]
  frame=from;init()
  const log=[]
  cues=[]

  for(frame=from;frame<to;frame++){
    if(preview && (frame-from)%preview && frame!==to-1)continue
    const old=tick
    set((frame-from)/(to-from-1))
    if(frame===from){
      draw(0)
      await new Promise(requestAnimationFrame)
    }
    draw((frame===from)?0:min(.0333,(tick-old)/120))
    const file=(preview?'q':'')+name+pad(frame)
    const row={f:frame,t:tick,n:+g.night,m:g.combo.last,c:g.combo.count,hp:g.fight.foes[0].hp,hits:g.street.combo,fx:g.finishAge}
    log.push(row)
    await save(file)
  }

  if(!preview)await save(name,JSON.stringify({log,cues}))
  output[name]=[log.length,Math.round(performance.now()-start),log.at(-1).c,log.at(-1).hp]
 }
 return output
}
