import {wordmark,seal} from './wordmark.js'
const {PI,sin,cos,min,max,abs,pow}=Math
const W=1920,H=1080,cx=960,cy=540
const out=document.querySelector('canvas')
out.width=W;out.height=H
const c=out.getContext('2d',{alpha:false})
const pad=t=>String(t).padStart(4,'0')
const directory='/output/launch/render/'
const clamp=t=>max(0,min(1,t))
const sm=t=>(t=clamp(t),t*t*(3-2*t))
const ramp=(t,a,b)=>sm((t-a)/(b-a))
const fade=(t,a,b,d=8)=>ramp(t,a,a+d)*ramp(t,b,b-d)
const mix=(a,b,t)=>a+t*(b-a)
const title=wordmark()
const query=async(name)=>{
 const r=await fetch(directory+name,{cache:'no-store'})
 if(!r.ok)throw Error(name)
 return name.endsWith('.jpg')?createImageBitmap(await r.blob()):r.json()
}
const cuts=[
 ['edge',0],['jade',48],['neon',96],['bolt',144],['roofs',192],['river',288],['wall',384],
 ['raid',432],['guardian',480],['rush',528],['duel',576],['gold',768]]
const states={}
await Promise.all(cuts.map(async([k])=>{
 const {log}=await query(k+'.json')
 let prev=-1
 for(const l of log){
  if(l.c!==prev){prev=l.c;log.last=l.f}
  states[k+l.f]={...l,change:log.last}
 }
}))
const words=(message,x,y,size,space=1,color='#fff8e3',font='600 Times New Roman')=>{
 c.save()
 c.textAlign='center'
 c.font=font.split(' ')[0]+' '+size+'px '+font.split(' ').slice(1).join(' ')
 c.textBaseline='middle';c.fillStyle=color
 c.letterSpacing=space+'px'
 c.fillText(message,x+space*.5,y)
 c.restore()
}
function glow(x,y,r,a,b,ratio=1){
 c.save();c.translate(x,y);c.scale(1,ratio)
 const g=c.createRadialGradient(0,0,1,0,0,r)
 g.addColorStop(0,a);g.addColorStop(1,b)
 c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore()
}
function line(x1,y1,x2,y2,col,width=1){
 c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=width;c.stroke()
}
function split(b,x,lean,col,energy=1){
 c.save()
 c.beginPath();c.moveTo(x+lean,0);c.lineTo(W,0);c.lineTo(W,H);c.lineTo(x-lean,H);c.closePath()
 c.clip();c.drawImage(b,0,0,W,H);c.restore()
 c.save();c.globalCompositeOperation='screen';c.translate(x,cy);c.rotate(Math.atan(lean/cy))
 const g=c.createLinearGradient(-164,0,164,0)
 for(const [k,opacity] of [[0,0],[.36,.22],[.48,.6],[.5,1],[.52,.36],[.68,.1],[1,0]])g.addColorStop(k,col+Math.round(255*opacity).toString(16).padStart(2,'0'))
 c.globalAlpha=energy
 c.fillStyle=g;c.fillRect(-164,-840,328,1680)
 line(0,-900,0,900,'#fffbe8',3+5*energy)
 line(13,-900,13,900,'#ffffde',1.7)
 c.restore()
}
function endCard(t,b,poster){
 const u=clamp((t-768)/95)
 const impact=pow(1-ramp(t,768,780),2)
 split(b,960,232,'#9df0ff',.29+.70*impact)
 c.save()
 const g=c.createLinearGradient(0,0,W,0)
 for(const [k,v]of [[0,'#160d0d32'],[.18,'#1e141006'],[.29,'#140b0caa'],[.46,'#100e12fc'],[.56,'#071219fc'],[.71,'#04162095'],[.83,'#00152402'],[1,'#04112938']])g.addColorStop(k,v)
 c.fillStyle=g;c.fillRect(0,0,W,H)
 const under=c.createLinearGradient(0,0,0,1080)
 under.addColorStop(0,'#06071777');under.addColorStop(.32,'#130b1100');under.addColorStop(.55,'#01030800');under.addColorStop(.93,'#040812de');under.addColorStop(1,'#000108')
 c.fillStyle=under;c.fillRect(0,0,W,H)
 c.globalCompositeOperation='screen'
 for(let i=0;i<130;i++){
  const x=(i*43.892+i*i*23.35)%1950+u*30*sin(i),y=(i*213.174+45)%1280-u*95
  const r=.5+1.8*sin(i)**2
  c.fillStyle=x<960?'#ffbf6b':'#84dffc'
  c.globalAlpha=.12+.57*pow(.5+.5*sin(i*7+u*7),2);c.beginPath();c.ellipse(x,y,r,.85*r,0,0,2*PI);c.fill()
 }
 c.globalAlpha=1
 glow(730,440,455,'#ff621f23','#f0280100')
 glow(1180,414,430,'#157aff28','#249eff00')
 c.globalCompositeOperation='source-over'
 const scale=.99+.15*impact+.045*u
 c.translate(cx,cy);c.scale(scale,scale)
 c.shadowColor='#02050bdd';c.shadowBlur=28;c.shadowOffsetY=10
 c.drawImage(title,-521,-306,1040,459)
 c.shadowBlur=0;c.shadowOffsetY=0
 seal(c,361,-155,'凌空逐影',62)
 c.globalAlpha=ramp(t,769,780)
 c.shadowColor='#010108';c.shadowBlur=18
 words('BETWEEN WORLDS',0,147,36,12+6*u,'#f1eadc','500 Georgia')
 c.globalAlpha=ramp(t,782,799)
 words(poster?'凌空逐影':'即刻入界',0,299-9*ramp(t,782,799),33,12,'#fbeada','700 "Songti SC",serif')
 line(-157,290,-112,290,'#e2a15d',1.6);line(112,290,157,290,'#71c4dd',1.6)
 c.restore()
}

function names(f,night){
 const start=night?101:7,stop=night?172:88
 const op=fade(f,start,stop,10)
 if(!op)return
 c.save();c.globalAlpha=op
 const x=260,y=714
 c.translate(x-17+17*ramp(f,start,start+19),y)
 glow(0,0,435,'#081023c6','#02051100',.72)
 c.shadowColor='#04101f';c.shadowBlur=14;c.shadowOffsetY=3
 words(night?'岑七':'陆舟',-20,-16,85,13,'#fff7df','900 "Songti SC",serif')
 c.shadowBlur=0;c.shadowOffsetY=0
 if(!night)seal(c,96,-15,'长安',39)
 else{
  c.save()
  c.fillStyle='#73f9fa';c.fillRect(77,-54,38,78)
  for(let i=0;i<2;i++)words('霓安'[i],96,-32+i*34,27,0,'#061629','700 "PingFang SC"')
  c.restore()
 }
 words(night?'CEN QI':'LU ZHOU',0,64,24,7+(f-start)*.035,night?'#9eefff':'#ffe1ad','500 Georgia')
 c.restore()
}
function combo(f,st){
 if(st.c<2)return
 const age=f-st.change
 const pop=Math.exp(-age/3)
 const night=st.n
 const color=night?'#9dfaf6':'#ffe3a5'
 c.save()
 c.globalAlpha=fade(f,610,768,5)
 c.translate(245,582)
 glow(-24,0,455,'#050912d6','#02031300',.53)
 c.translate(-80,-30)
 c.transform(1,0,-.14,1,0,0)
 c.shadowColor='#010514';c.shadowBlur=17;c.shadowOffsetY=5
 words(String(st.c),0,0,137+pop*47,0,color,'900 Arial')
 words('COMBO',122,17,32,1,'#fffcf1','900 Arial')
 c.shadowBlur=0;c.shadowOffsetY=0
 line(-75,56,260,56,color,1.6)
 line(-68,59,-68+st.c*36,59,color,5)
 c.restore()
}


const impacts=[[178,.032],[188,.035],[201,.032],[253,.025],[306,.024],[337,.032],[401,.022],[444,.055],[456,.04],[468,.069],[600,.053],[612,.029],[628,.037],[648,.075],[672,.023],[682,.05],[702,.056],[716,.024],[730,.032],[744,.083]]
function energy(t){
 let bump=0
 for(const [beat,scale] of impacts)if(t>=beat&&t<beat+10)bump+=scale*(1-ramp(t,beat,beat+10))**2
 return bump
}
function glints(t,night,power){
 c.save();c.globalCompositeOperation='screen'
 if(power>0)glow(975,461,1000,(night?'#81cfff':'#ffcc72')+Math.round(power*255).toString(16).padStart(2,'0'),'#00000000')
 for(const f of [253,337,672]){
  if(abs(f-t)>4)continue
  c.save()
  const x=cx-(t-f)*356
  c.translate(x,cy)
  c.rotate(.48)
  c.globalAlpha=.53*(1-abs(t-f)/5)
  glow(0,0,266,f===253?'#ffe8a4':'#7fffff','#00000000',5.8)
  for(let i=0;i<16;i++){
   const dx=137*sin(i*8)*sin(i*8)-66
   const y=810*cos(7*i)+55*(f-t)
   line(dx,y,dx,y-60-i*25,'#ddfaff',1.4)
  }
  c.restore()
 }
 if(t>=766 && t<779){
  c.globalAlpha=t<768?.14*(t-765):.55*(1-ramp(t,768,778))**2
  glow(910,507,1610,'#fffdea','#ffe89f00',.82)
 }
 c.restore()
}
async function render(t,poster=false){
 const [key]=cuts.findLast(([,n])=>t>=n)
 const st=states[key+t]
 const wipe=t>=86&&t<=105
 const [src,b]=await Promise.all([(wipe?'jade':key)+pad(t)+'.jpg',wipe?'neon'+pad(t)+'.jpg':t>=768?'blue'+pad(t)+'.jpg':null].map(k=>k?query(k):null))
 c.save()
 const power=energy(t)
 const zoom=1+power+.085*ramp(t,730,767)*Number(t<768)
 c.drawImage(src,cx*(1-zoom),cy*(1-zoom),W*zoom,H*zoom)
 if(wipe)split(b,mix(2350,-430,ramp(t,86,105)),275,'#7deaff')
 if(t>=768)endCard(t,b,poster)
 if(t<172)names(t,t>=96)
 if(key==='duel')combo(t,st)
 glints(t,st.n,power)
 const bars=poster?0:Math.round(78*(1-ramp(t,179,194))+57*fade(t,477,577,8))
 c.fillStyle='#030408';c.fillRect(0,0,W,bars);c.fillRect(0,H-bars,W,bars)
 c.restore()
 src.close();b?.close()
}
async function save(name){
 const body=await new Promise(r=>out.toBlob(r,'image/jpeg',.977))
 const r=await fetch('/film/'+name+'.jpg',{method:'POST',headers:{'x-camera':window.key},body})
 if(!r.ok)throw Error('save '+name+' '+r.status)
}
window.edit=async(which=Array.from({length:864},(_,i)=>i))=>{
 const start=performance.now()
 for(const t of which){await render(t);await save('f'+pad(t))}
 return [which.length,Math.round(performance.now()-start)]
}
window.poster=async(t=824)=>{await render(t,true);await save('cover')}
window.startFilm=true
