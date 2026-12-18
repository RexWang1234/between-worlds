import * as T from 'three/webgpu'
import { lights } from './city-tours.ts'
import { market } from './city-market.ts'
import type { CityGame } from './city-game.ts'
const { PI, sin, cos } = Math

// A small, double-border seal. It is kept legible by orienting just the
// plaque towards the lens. Its ground pattern and orbit stay in world space.
function plaque(word: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 192
  const c = canvas.getContext('2d')!
  c.translate(96, 96)
  c.fillStyle = '#8b3425'
  c.strokeStyle = '#ffe58f'
  c.lineWidth = 5
  c.rotate(PI / 4)
  c.fillRect(-63, -63, 126, 126)
  for (const r of [54, 63]) {
    c.strokeRect(-r, -r, r * 2, r * 2)
    c.lineWidth = 2
  }
  c.rotate(-PI / 4)
  c.font = 'bold 66px "Songti SC",serif'
  c.fillStyle = '#fff4c9'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(word, 0, 4)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  const sign = new T.Sprite(new T.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }))
  return sign
}

export function cityLights(scene: T.Scene, game: CityGame) {
  const bright = new T.MeshBasicMaterial({ color: 0xffecab })
  const lit = new T.MeshBasicMaterial({ color: 0x5cfed4 })
  const lamps = lights.map((l) => {
    const group = new T.Group()
    group.position.set(l.x, 0.036, l.z)
    scene.add(group)
    const seal = plaque(l.dir)
    seal.scale.setScalar(1.35)
    group.add(seal)
    const pattern = new T.Group()
    const ring = new T.Mesh(new T.RingGeometry(1.87, 1.94, 72).rotateX(-PI / 2), bright)
    const inner = new T.Mesh(new T.RingGeometry(1.53, 1.56, 8).rotateX(-PI / 2), bright)
    const gem = new T.Mesh(new T.OctahedronGeometry(0.147), bright)
    const sparks = new T.InstancedMesh(new T.OctahedronGeometry(0.039), bright, 16)
    pattern.add(inner, sparks)
    group.add(pattern, ring, gem)
    const axis = new T.Object3D()
    return (t: number, done: boolean) => {
      pattern.rotation.y = t * 0.45
      seal.visible = gem.visible = !done
      seal.position.y = 1.76 + sin(t * 2.6) * 0.12
      gem.position.y = seal.position.y - 0.86
      gem.scale.y = 1.65
      gem.rotation.y = t * 1.4
      inner.material = ring.material = sparks.material = done ? lit : bright
      for (let i = 0; i < 16; i++) {
        const a = i * 2.399,
          r = 1.68 + 0.12 * sin(a + t)
        const progress = (i / 16 + t * 0.44) % 1
        axis.position.set(r * sin(a), 0.04 + (done ? 0.13 : 1.54) * progress, r * cos(a))
        axis.scale.set(1, 2.4, 1).multiplyScalar(sin(PI * progress))
        axis.updateMatrix()
        sparks.setMatrixAt(i, axis.matrix)
      }
      sparks.instanceMatrix.needsUpdate = true
    }
  })
  const shops = market(scene, game)
  return (reduced: boolean) => {
    const t = reduced ? 0 : game.time
    bright.color.set(game.night ? 0xffaf65 : 0xffe493)
    lamps.forEach((place, i) => place(t, game.tours.lit.has(i)))
    shops(reduced)
  }
}
