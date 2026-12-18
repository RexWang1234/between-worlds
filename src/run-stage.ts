import * as T from 'three/webgpu'
import { mix, positionWorld, smoothstep, texture, uniform, uv, vec2, color, sin } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lanterns } from './run-course.ts'
import type { StreetGame } from './run-game.ts'

// Bend a continuous 3-district panorama around the traversable street. UVs
// follow the fold; hero, shadows and platforms remain in metres.
export async function panorama(scene: T.Scene) {
  const loader = new T.TextureLoader()
  const names = ['quay', 'market', 'ward']
  const maps = await Promise.all(
    names
      .flatMap((name) => [name, name + '-future'])
      .map(async (name) => {
        const data = document.getElementById('art-' + name)?.textContent
        const t = await loader.loadAsync(data || import.meta.env.BASE_URL + 'art/' + name + '.jpg')
        t.colorSpace = T.SRGBColorSpace
        t.wrapS = t.wrapT = T.MirroredRepeatWrapping
        t.anisotropy = 4
        return t
      }),
  )
  const pos: number[] = [],
    coords: number[] = [],
    faces: number[] = []
  for (const [z, height, v] of [
    [-34, 5.9, -0.25],
    [-6.1, 5.9, 0.04],
    [-4.32, 5.9, 0.093],
    [-4.32, 0, 0.389],
    [4.35, 0, 0.722],
    [8.6, 0, 0.975],
    [32, 0, 1.41],
  ]) {
    const i = pos.length / 3
    for (const x of [-40, 94]) {
      pos.push(x, height - 0.018, z)
      coords.push((x - 27) / 25 + 0.5, 1 - v)
    }
    if (i) faces.push(i - 2, i, i - 1, i - 1, i, i + 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
  geo.setIndex(faces)
  const focus = uniform(new T.Vector3()),
    progress = uniform(1),
    next = uniform(0)
  const mat = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const dist = positionWorld.sub(focus).length()
  const ripple = sin(positionWorld.z.mul(4).add(positionWorld.x.mul(2))).mul(0.14)
  const wave = progress.mul(23).sub(0.86).sub(dist).add(ripple)
  const blend = mix(next.oneMinus(), next, smoothstep(-0.72, 0.72, wave))
  const part = (i: number, offset: number) => {
    const coord = uv().add(vec2(offset, 0))
    return mix(texture(maps[i], coord).rgb, texture(maps[i + 1], coord).rgb, blend)
  }
  const seam = uv().x.add(sin(uv().y.mul(25)).mul(0.013))
  const street = mix(
    mix(part(0, 0.9), part(2, 0), smoothstep(0.013, 0.095, seam)),
    part(4, -0.9),
    smoothstep(0.905, 0.986, seam),
  )
  const pulse = smoothstep(0, 0.54, wave.abs()).oneMinus().mul(0.59)
  mat.colorNode = street.add(color('#8afaff').mul(pulse))
  mat.addEventListener('dispose', () => maps.forEach((t) => t.dispose()))
  scene.add(new T.Mesh(geo, mat))
  const shade = new T.Mesh(
    new T.PlaneGeometry(67, 8.61).rotateX(-Math.PI / 2),
    new T.ShadowMaterial({ opacity: 0.47, color: 0x1e142a, depthWrite: false }),
  )
  shade.receiveShadow = true
  shade.position.set(27, -0.001, 0)
  scene.add(shade)

  const verge: T.BufferGeometry[] = [],
    inlay: T.BufferGeometry[] = []
  for (const z of [-4.18, 4.18]) {
    for (let i = 0; i < 45; i++) {
      verge.push(new T.BoxGeometry(1.185, 0.106, 0.2).translate(i * 1.2 + 0.6, 0.038, z))
      inlay.push(new T.BoxGeometry(0.97, 0.012, 0.018).translate(i * 1.2 + 0.6, 0.096, z))
    }
  }
  const stone = new T.Mesh(mergeGeometries(verge), new T.MeshStandardMaterial({ color: 0x5c4736 }))
  const metal = new T.Mesh(mergeGeometries(inlay), new T.MeshBasicMaterial({ color: 0xf5c27a }))
  const gold = new T.Color(0xf3bd72),
    ice = new T.Color(0x56ddff)
  scene.add(stone, metal)
  return (p: T.Vector3, future: boolean, transition: number, night: number) => {
    focus.value.copy(p)
    focus.value.y += 0.7
    next.value = Number(future)
    progress.value = transition
    metal.material.color.copy(gold).lerp(ice, night)
  }
}

function aura() {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const ctx = c.getContext('2d')!,
    g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.35, '#ffffff77')
  g.addColorStop(1, '#ffffff00')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 96, 96)
  return new T.CanvasTexture(c)
}
export function waymarks(scene: T.Scene) {
  const glowMap = aura()
  const glowMat = new T.SpriteMaterial({
    map: glowMap,
    color: 0xffae3a,
    transparent: true,
    opacity: 0.62,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const trim = new T.MeshBasicMaterial({ color: 0xfee5a5 })
  const core = new T.MeshBasicMaterial({ color: 0xfff7cd })
  const brass = new T.MeshStandardMaterial({ color: 0x9c4b10, metalness: 0.31, roughness: 0.46 })
  const glow = new T.MeshBasicMaterial({
    color: 0xffb532,
    transparent: true,
    opacity: 0.87,
    depthWrite: false,
    side: T.DoubleSide,
  })
  const petals: T.BufferGeometry[] = []
  for (let i = 0; i < 8; i++) {
    petals.push(
      new T.OctahedronGeometry(1)
        .scale(0.071, 0.134, 0.056)
        .rotateX(0.64)
        .translate(0, -0.03, 0.127)
        .rotateY((i * Math.PI) / 4),
    )
  }
  const flower = mergeGeometries(petals)
  const gem = new T.OctahedronGeometry(0.131, 1).scale(0.94, 1.35, 0.94)
  const ground = new T.RingGeometry(0.266, 0.29, 32).rotateX(-Math.PI / 2)
  const band = mergeGeometries([
    new T.TorusGeometry(0.28, 0.012, 5, 32).toNonIndexed(),
    new T.OctahedronGeometry(0.046).translate(0, 0.28, 0),
  ])
  const foot = new T.CylinderGeometry(0.128, 0.068, 0.051, 8)
  const lights = lanterns.map(([x, z, y]) => {
    const node = new T.Group(),
      flowerRoot = new T.Group()
    node.position.set(x, y + 0.057, z)
    const base = new T.Mesh(foot, brass)
    base.position.y = -0.161
    const bulb = new T.Mesh(gem, core)
    bulb.position.y = 0.059
    const halo = new T.Sprite(glowMat)
    halo.scale.setScalar(1.32)
    node.add(new T.Mesh(ground, glow), flowerRoot)
    flowerRoot.add(new T.Mesh(flower, glow), bulb, base, new T.Mesh(band, trim), halo)
    scene.add(node)
    return { node, flowerRoot }
  })
  const gate = new T.Group()
  const edge = new T.MeshBasicMaterial({
    color: 0x82f1ff,
    transparent: true,
    opacity: 0.92,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const beacon = new T.MeshBasicMaterial({
    color: 0x82f1ff,
    transparent: true,
    opacity: 0.18,
    side: T.DoubleSide,
    depthWrite: false,
    depthTest: false,
  })
  const column = new T.Mesh(new T.CylinderGeometry(1.27, 1.27, 3.1, 48, 1, true), beacon)
  column.position.y = 1.56
  const halo = new T.Mesh(new T.RingGeometry(1.23, 1.27, 48).rotateX(-Math.PI / 2), edge)
  halo.position.y = 3.11
  const emblem = new T.Mesh(new T.OctahedronGeometry(0.17).scale(1, 1.7, 1), edge)
  emblem.position.y = 3.1
  const plane = new T.Mesh(new T.RingGeometry(1.23, 1.3, 64).rotateX(-Math.PI / 2), edge)
  gate.add(plane, halo, emblem, column)
  const runes: T.BufferGeometry[] = []
  for (let i = 0; i < 12; i++) {
    runes.push(new T.RingGeometry(1.34, 1.37, 8, 1, (i * Math.PI) / 6, 0.36).rotateX(-Math.PI / 2))
    runes.push(
      new T.OctahedronGeometry(0.066)
        .scale(1, 1.72, 1)
        .translate(0, 0.1, 1.27)
        .rotateY((i * Math.PI) / 6),
    )
  }
  const dials = new T.Mesh(mergeGeometries(runes.map((g) => (g.index ? g.toNonIndexed() : g))), edge)
  gate.add(dials)
  scene.add(gate)
  const line = new T.Group()
  for (const z of [-3.8, 3.8]) {
    const post = new T.Mesh(new T.CylinderGeometry(0.043, 0.064, 1.65, 8), brass)
    post.position.set(0, 0.81, z)
    const bead = new T.Mesh(gem, edge)
    bead.position.set(0, 1.72, z)
    line.add(post, bead)
  }
  const stripe: T.BufferGeometry[] = []
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < 2; j++)
      stripe.push(new T.BoxGeometry(0.16, 0.017, 0.16).translate(0.16 * j, 0, (i - 11.5) * 0.32 + j * 0.16))
  line.add(new T.Mesh(mergeGeometries(stripe), edge))
  scene.add(line)
  const dot = new T.Mesh(new T.RingGeometry(0.275, 0.302, 32).rotateX(-Math.PI / 2), trim)
  const contact = new T.Mesh(
    new T.PlaneGeometry(1.22, 0.91).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: glowMap,
      color: 0x1e0e19,
      transparent: true,
      depthWrite: false,
      opacity: 0.87,
    }),
  )
  scene.add(dot, contact)
  return (game: StreetGame, time: number, reduced: boolean, camera: T.Camera) => {
    const t = reduced ? 0 : time,
      p = game.player
    for (const [idx, { node, flowerRoot }] of lights.entries()) {
      node.visible =
        (game.mode === 'lights' || game.mode === 'free') &&
        !game.flames.has(idx) &&
        Math.abs(node.position.x - p.position.x) < 15
      if (!node.visible) continue
      flowerRoot.position.y = 0.78 + 0.09 * Math.sin(t * 2.5 + idx)
      flowerRoot.quaternion.copy(camera.quaternion)
    }
    const next = game.target
    gate.visible = game.mode === 'relay' && !!next
    line.visible = game.mode === 'race'
    if (next && (gate.visible || line.visible)) {
      gate.position.set(next.x, 0.03, next.z)
      line.position.set(next.x, 0.021, 0)
      edge.color.set(next.kind === 1 ? 0x4afaff : 0xffda73)
      beacon.color.copy(edge.color)
      beacon.opacity = 0.116 + 0.02 * Math.sin(t * 3)
      emblem.position.y = 3.1 + 0.09 * Math.sin(3 * t)
      dials.rotation.y = t * 0.62
    }
    const y = p.shadowHeight
    contact.position.copy(p.position).y = y + 0.043
    contact.material.opacity = 0.84 - Math.min(0.51, (p.position.y - y) * 0.16)
    dot.visible = !p.grounded
    dot.position.copy(contact.position).y += 0.012
    dot.scale.setScalar(1 + 0.18 * (p.position.y - y))
  }
}
