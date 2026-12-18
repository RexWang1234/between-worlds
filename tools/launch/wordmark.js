// Original pressure strokes for the two display glyphs. Each knot stores x, y and half width.
const strokes=[
 [[-34,56,1],[7,57,9],[50,52,13],[152,36,12],[231,25,14],[270,21,18],[306,28,5],[311,34,0]],
 [[30,96,1],[45,105,14],[51,128,17],[54,190,15],[55,243,13],[50,271,1]],
 [[33,125,1],[64,112,10],[172,94,10],[237,85,14],[262,79,18],[281,92,15],[277,124,14],[273,196,16],[269,237,19],[258,264,19],[244,270,10],[202,231,0]],
 [[98,53,1],[116,66,14],[117,87,13],[110,134,11],[96,177,9],[77,211,4],[61,229,.1]],
 [[72,144,0],[100,157,8],[128,183,11],[136,205,5],[136,215,0]],
 [[171,39,.5],[194,49,15],[193,77,14],[180,129,12],[162,172,9],[136,213,6],[93,251,0]],
 [[146,133,0],[181,146,8],[212,166,14],[221,186,12],[220,203,1]],
 // 界
 [[36,42,0],[53,53,13],[60,72,14],[63,121,13],[69,148,9],[75,153,1]],
 [[48,61,1],[87,49,9],[168,33,11],[222,25,14],[242,23,14],[260,32,12],[253,53,13],[239,91,16],[228,127,14],[221,135,0]],
 [[61,98,0],[97,88,7],[187,70,9],[219,73,0]],
 [[130,43,1],[151,50,13],[151,74,12],[146,115,8],[138,128,.5]],
 [[64,136,1],[90,129,9],[197,110,11],[232,113,6],[238,117,0]],
 [[128,115,1],[145,132,15],[118,163,14],[72,197,11],[20,226,6],[-56,250,0]],
 [[136,124,0],[167,140,8],[206,160,13],[259,179,18],[306,185,17],[358,185,8],[410,177,.1]],
 [[97,171,.1],[113,186,13],[113,213,14],[104,242,11],[79,274,8],[48,296,3],[13,311,0]],
 [[167,159,.1],[189,173,16],[195,191,14],[198,253,15],[198,288,11],[194,325,0]],
]
const {hypot,sin,cos}=Math
function pen(c,P,random) {
 const N=90,segments=P.length-1, knots=[]
 for(let n=0;n<=N;n++){
   const t=n/N*segments,j=Math.min(segments-1,Math.floor(t)),u=t-j
   const [p,q,r,s]=[-1,0,1,2].map(a=>P[Math.min(segments,Math.max(j+a,0))])
   const [x,y,w]=q.map((v,i)=>v+.5*((r[i]-p[i])*u+(2*p[i]-5*v+4*r[i]-s[i])*u*u+(-p[i]+3*v-3*r[i]+s[i])*u*u*u))
   knots.push({x,y,w:Math.max(.01,w)*(1+.05*(random()-.5))})
 }
 for(const [i,k] of knots.entries()){
  const v=knots[Math.min(N,i+1)],u=knots[Math.max(0,i-1)]
  const d=hypot(u.x-v.x,u.y-v.y)
  k.nx=(u.y-v.y)/d;k.ny=(v.x-u.x)/d
 }
 for(let j=0;j<105;j++){
   const h=2*random()-1, tiny=j>=74, offset=tiny?h*1.46:h, slit=j>92
   const grain=random()*31
   const end=tiny?Math.floor(N*(.42+.58*random())):N
   const start=tiny?Math.floor(end*.82*random()):0
   c.globalCompositeOperation=slit?'destination-out':'source-over'
   c.globalAlpha=slit?.12+.28*random():tiny?.28+.7*random():.88
   c.lineWidth=tiny?.25+random()*.75:1.28+1.4*random()
   c.beginPath()
   for(let i=start;i<=end;i++) {
    const k=knots[i]
    const d=offset*k.w+.35*sin(grain+i*.1)+.24*random()
    c.lineTo(k.x+d*k.nx,k.y+d*k.ny)
   }
   c.stroke()
 }
 c.globalAlpha=1;c.globalCompositeOperation='source-over'
}
export function wordmark(){
 const m=document.createElement('canvas')
 m.width=2200;m.height=970
 const c=m.getContext('2d')
 let seed=375251
 const r=()=>((seed=seed*16807%2147483647)/2147483647)
 c.save()
 c.translate(332,144)
 c.scale(2.6,2.42);c.transform(1,-.062,-.16,1,0,0)
 c.strokeStyle='#fff'
 for(const [i,path] of strokes.entries()){
  if(i===7)c.translate(304,-4)
  pen(c,path,r)
 }
 for(let i=0;i<226;i++){
  const p=strokes[Math.floor(r()*strokes.length)]
  const k=p[Math.floor(p.length*r())]
  const x=k[0]+(strokes.indexOf(p)<7?-304:0)+r()*67-33
  const y=k[1]+r()*43-22
  const rad=.18+2.26*r()**4
  c.beginPath()
  c.ellipse(x,y,rad*1.58,rad,r()-.3,0,Math.PI*2)
  c.fill()
 }
 c.restore()
 c.globalCompositeOperation='source-in'
 const g=c.createLinearGradient(0,260,2200,500)
 for(const [k,color] of [[0,'#f7b26c'],[.28,'#fff2ca'],[.49,'#fff9ed'],[.72,'#e5ffff'],[1,'#60e4fe']])g.addColorStop(k,color)
 c.fillStyle=g;c.fillRect(0,0,m.width,m.height)
 return m
}
export function seal(c,x,y,words,w=62){
 c.save();c.translate(x,y);c.rotate(-.055)
 const rows=2,cols=words.length/rows,h=w*rows/cols
 c.fillStyle='#c53723';c.beginPath();c.roundRect(-w/2,-h/2,w,h,5);c.fill()
 c.strokeStyle='#ffb888';c.lineWidth=1.5;c.strokeRect(-w/2+3,-h/2+3,w-6,h-6)
 c.fillStyle='#fff3dc'
 c.font='900 '+w/cols*.79+'px "Songti SC",serif'
 c.textBaseline='middle';c.textAlign='center'
 for(let i=0;i<words.length;i++)c.fillText(words[i],w*(.5-(Math.floor(i/2)+.5)/cols)*.85,h*(i%2-.5)*.40)
 c.restore()
}
