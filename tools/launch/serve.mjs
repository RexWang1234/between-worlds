import {createServer} from 'vite'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {randomBytes} from 'node:crypto'
const root='output/launch/render'
await mkdir(root,{recursive:true})
const key=randomBytes(20).toString('hex')
const proto='http://127.0.0.1:5238'
const s=await createServer({
  server:{host:'127.0.0.1',port:5238,strictPort:true,hmr:false,cors:false,watch:{ignored:['**/output/**']}},
  plugins:[{name:'film-lens',enforce:'pre',
    transformIndexHtml(t){return t.replace('CAMERA_KEY',key)},
    async transform(code,id){
      if(!id.endsWith('/src/city-view.ts'))return
      return code.replace('camera.lookAt(aim)','camera.lookAt(aim); game.lensTrack?.(camera)')
        .replace('const scale = Math.min(devicePixelRatio, cap, Math.sqrt(3300000 / (innerWidth * innerHeight)))','const scale = 1')
        .replace('renderer.render(district.scene, camera)',`
          if(game.clean){
            marker.visible=false
            for(const x of beacons)x.diamond.visible=false
            moving.traverse(o=>{if(o.isSprite)o.visible=false})
          }
          game.capture({renderer,district,camera,actors,moving,aim})
        `)
    },
    configureServer(server){
      server.middlewares.use(async(req,res,next)=>{
        const match=/^\/film\/([a-z0-9_-]{1,26})\.(jpg|json)$/.exec(req.url)
        if(!match)return next()
        if(req.method!=='POST'||req.headers.origin!==proto||req.headers['x-camera']!==key){
          res.writeHead(403);res.end();return
        }
        const chunks=[];let size=0
        for await(const b of req){size+=b.length;if(size>4000000){res.writeHead(413);res.end();return}chunks.push(b)}
        await writeFile(root+'/'+match[1]+'.'+match[2],Buffer.concat(chunks))
        res.writeHead(204);res.end()
      })
    }
  }]
})
await s.listen()
console.log(proto+'/tools/launch/')
