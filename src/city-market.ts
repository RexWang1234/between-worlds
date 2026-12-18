import * as T from 'three/webgpu'
import { vendors, distance } from './city-tours.ts'
import { companionModels, follower, inlay } from './city-companions.ts'
import type { CityGame } from './city-game.ts'
const { PI, sin, cos } = Math

// Carved brass and enamel at the shop threshold. The same symbols light up on
// the street plates of the lower city, leaving the view of the doorway clear.
function threshold(i: number, night: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 384
  const c = canvas.getContext('2d')!
  c.translate(192, 192)
  const ink = night ? '#06172b' : '#143f3b'
  const gold = night ? ['#52ffee', '#ff76c2', '#ffe18c'][i] : '#f5bc69'
  const highlight = night ? '#f3faff' : '#fff2cb'
  c.lineJoin = c.lineCap = 'round'
  function rim(r: number, w: number, color: string, fill = '') {
    c.beginPath()
    if (night) {
      for (let j = 0; j < 8; j++) {
        const a = ((j + 0.5) * PI) / 4
        c.lineTo(r * cos(a), r * sin(a))
      }
      c.closePath()
    } else c.arc(0, 0, r, 0, 2 * PI)
    if (fill) {
      c.fillStyle = fill
      c.fill()
    }
    c.strokeStyle = color
    c.lineWidth = w
    c.stroke()
  }
  rim(179, 10, ink, ink)
  rim(174, 5, gold)
  rim(138, 3, gold)
  c.strokeStyle = gold
  c.lineWidth = 5
  for (let j = 0; j < 8; j++) {
    c.beginPath()
    if (night) {
      c.moveTo(-34, 144)
      c.lineTo(34, 144)
    } else {
      c.moveTo(-48, 148)
      c.quadraticCurveTo(-7, 162, 0, 144)
      c.quadraticCurveTo(7, 162, 48, 148)
    }
    c.stroke()
    c.rotate(PI / 4)
  }
  c.strokeStyle = gold
  c.fillStyle = highlight
  c.lineWidth = 9
  if (i === 0) {
    // Crane
    c.fill(new Path2D('M-23 18 L-96 -64 L45 6 L62 -56 L103 -49 L71 -37 L49 42 L13 68 L-97 73 Z'))
    c.fillStyle = gold
    c.fill(new Path2D('M-12 -37 L12 -85 L40 -11 Z'))
  } else if (i === 1) {
    // Faceted pendant
    c.stroke(new Path2D('M0 -100 L76 0 L0 100 L-76 0 Z'))
    c.fill(new Path2D('M0 -68 L47 0 L0 68 L-47 0 Z'))
  } else {
    // Hot tea
    c.fill(new Path2D('M-82 0 H65 Q50 64 -10 64 Q-67 63 -82 0'))
    c.stroke(
      new Path2D(
        'M48 6 C111 -14 93 45 44 36 M-57 77 H43 M-24 -22 C-50 -47 -6 -52 -28 -85 M12 -22 C-14 -47 30 -52 8 -85',
      ),
    )
  }
  const tile = new T.CanvasTexture(canvas)
  tile.colorSpace = T.SRGBColorSpace
  tile.anisotropy = 4
  const disc = new T.Mesh(
    new T.PlaneGeometry(1.47, 1.47).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      map: tile,
      transparent: true,
      depthWrite: false,
      opacity: 0.87,
    }),
  )
  disc.position.y = 0.038
  return disc
}

// The little porcelain shop cat raises its paw at approaching travellers.
function greeter(parent: T.Group, night: boolean, accent: number) {
  const head = new T.Group(),
    paw = new T.Group(),
    cat = inlay(head),
    hand = inlay(paw)
  const shell = night ? 0x7399ba : 0xffefcf
  const eye = night ? accent : 0x271826
  cat.oval(shell, 0, 0.161, 0, 0.138, 0.183, 0.133)
  cat.oval(shell, 0, 0.365, 0, 0.184, 0.151, 0.153)
  cat.disc(accent, 0, 0.237, 0, 0.135, 0.036, night)
  cat.oval(0xffb945, 0, 0.213, 0.133, 0.034, 0.034, 0.034, true)
  cat.oval(0xff8b6f, 0, 0.347, 0.153, 0.016, 0.013, 0.013, true)
  for (const k of [-1, 1]) {
    cat.add(new T.ConeGeometry(0.095, 0.18, 4).rotateZ(-0.33 * k).translate(0.113 * k, 0.483, 0), shell)
    cat.facet(
      night ? accent : 0xff9f85,
      [0.151 * k, 0.563, 0.02],
      [0.074 * k, 0.45, 0.078],
      [0.155 * k, 0.45, 0.073],
      true,
    )
    cat.oval(eye, 0.079 * k, 0.388, 0.135, 0.018, 0.032, 0.014, true)
    cat.oval(shell, 0.083 * k, 0.042, 0.104, 0.061, 0.046, 0.06)
  }
  hand.oval(shell, 0, 0.057, 0, 0.053, 0.122, 0.054)
  hand.oval(accent, 0, 0.132, 0.041, 0.031, 0.033, 0.02, true)
  paw.position.set(-0.159, 0.141, 0.098)
  hand.bake()
  cat.bake()
  head.add(paw)
  head.position.set(-0.518, 0.843, 0.092)
  head.rotation.y = -0.39
  head.scale.setScalar(1.24)
  parent.add(head)
  return paw
}

function counter(index: number, night: boolean) {
  const group = new T.Group(),
    art = inlay(group)
  const dark = night ? 0x1d263e : 0x4e2319,
    red = night ? 0x435876 : 0x9d3725
  const accent = night ? [0x32f2fb, 0xff5da9, 0xffb246][index] : 0xd83119
  const trim = night ? accent : 0xe9b461
  art.box(red, 0, 0.438, 0, 1.49, 0.64, 0.51)
  for (const x of [-0.67, 0.67]) art.box(dark, x, 0.033, 0, 0.125, 0.066, 0.54)
  for (const y of [0.09, 0.762]) {
    art.box(dark, 0, y, 0, 1.62, 0.114, 0.64)
    art.box(trim, 0, y + 0.04, 0, 1.635, 0.022, 0.65, night)
  }
  for (const x of [-0.666, -0.25, 0.25, 0.666]) art.box(dark, x, 0.437, 0.265, 0.049, 0.61, 0.049)
  for (const x of [-0.46, 0, 0.46]) {
    art.box(trim, x, 0.632, 0.261, 0.34, 0.017, 0.027, night)
    art.oval(trim, x, 0.495, 0.268, 0.045, 0.045, 0.046)
  }
  art.box(night ? 0x071b2a : 0x0c635a, 0.216, 0.829, 0.008, 0.841, 0.022, 0.655)
  art.disc(dark, 0.216, 0.872, 0, 0.283, 0.089, false, 8)
  art.disc(trim, 0.216, 0.927, 0, 0.246, 0.027, true, 8)
  art.disc(night ? 0x143145 : 0x863c20, 0.216, 0.943, 0, 0.216, 0.009, true, 8)
  art.disc(trim, 0.216, 0.951, 0, 0.109, 0.01, true, 4)
  art.disc(dark, 0.216, 0.958, 0, 0.069, 0.01, false, 4)
  if (index === 2) {
    const porcelain = night ? 0x6d87aa : 0xffefcc
    art.oval(porcelain, 0.202, 1.079, 0, 0.184, 0.155, 0.184)
    art.disc(dark, 0.202, 1.209, 0, 0.115, 0.033)
    art.oval(trim, 0.202, 1.248, 0, 0.045, 0.042, 0.045, true)
    art.add(new T.TorusGeometry(0.095, 0.021, 6, 18).translate(0.368, 1.097, 0), porcelain)
    art.add(
      new T.CylinderGeometry(0.042, 0.072, 0.163, 8).rotateZ(0.688).translate(0.026, 1.137, 0),
      porcelain,
    )
    for (const z of [-0.131, 0.146]) {
      art.disc(porcelain, 0.586, 0.89, z, 0.072, 0.104)
      art.disc(0xb84e1a, 0.586, 0.943, z, 0.061, 0.006)
    }
  }
  art.bake()
  return { group, paw: greeter(group, night, accent) }
}

function pendant(style: number, night: boolean) {
  const root = new T.Group(),
    jewel = inlay(root)
  const color = style ? (night ? 0xff6db9 : 0xff998b) : night ? 0x5feaff : 0xffcb52
  if (style) {
    for (let i = 0; i < 5; i++) {
      const a = i * PI * 0.4
      const petal = night ? new T.OctahedronGeometry(1) : new T.SphereGeometry(1, 8, 6)
      jewel.add(
        petal
          .scale(0.048, 0.09, 0.032)
          .rotateZ(-a)
          .translate(0.093 * sin(a), 0.093 * cos(a), 0),
        color,
        true,
      )
    }
    jewel.oval(0xffedaf, 0, 0, 0.034, 0.056, 0.056, 0.055, true)
  } else {
    jewel.add(new T.TorusGeometry(0.118, 0.038, 8, night ? 4 : 20), color, true)
    jewel.add(new T.OctahedronGeometry(0.081), night ? 0xff5ab3 : 0x2ec5ad, true)
  }
  for (let j = -1; j <= 1; j++)
    jewel.add(
      new T.ConeGeometry(0.024, 0.237, 6).rotateZ(j * 0.183).translate(0.034 * j, -0.241, 0),
      color,
      true,
    )
  jewel.bake()
  return root
}

export function market(scene: T.Scene, game: CityGame) {
  const mount = companionModels(),
    follow = follower(scene, game, mount)
  const display = new T.Group(),
    showPet = mount(display)
  const ornaments = [pendant(0, false), pendant(0, true), pendant(1, false), pendant(1, true)]
  const preview = new T.Group()
  preview.add(...ornaments)
  const shops = vendors.map((v, i) => {
    const shop = new T.Group(),
      stand = new T.Group()
    const versions = [false, true].map((night) => {
      const { group, paw } = counter(i, night),
        plate = threshold(i, night)
      shop.add(plate)
      stand.add(group)
      return { group, paw, plate }
    })
    shop.position.set(v.x, 0, v.z)
    stand.position.set(1.53, 0, i === 2 ? -1.95 : -1.1)
    if (i === 0) stand.add(display)
    if (i === 1) stand.add(preview)
    shop.add(stand)
    scene.add(shop)
    return (t: number, night: boolean) => {
      shop.visible = distance(v, game.player.position) < 26
      if (!shop.visible) return
      const active = game.tours.vendor === i
      for (const [r, { group, paw, plate }] of versions.entries()) {
        group.visible = plate.visible = r === +night
        plate.material.opacity = active ? 1 : 0.84
        plate.scale.setScalar(active ? 1.035 + 0.036 * sin(t * 3) : 1)
        paw.rotation.x = active ? 0.49 + 0.44 * sin(t * 5.7) : 0.19
      }
    }
  })
  const equipped = ornaments.map((item) => item.clone()),
    pin = new T.Group()
  pin.add(...equipped)
  scene.add(pin)
  const trail = new T.InstancedMesh(
    new T.OctahedronGeometry(0.054),
    new T.MeshBasicMaterial({ color: 0xffdc6d }),
    22,
  )
  trail.frustumCulled = false
  trail.visible = false
  const tail = Array.from({ length: 22 }, () => new T.Vector3())
  const stamp = new T.Object3D()
  scene.add(trail)
  let previous = -1,
    lastSerial = -1
  return (reduced: boolean) => {
    const { time, night, tours, player: p } = game
    const t = reduced ? 0 : time,
      dt = Math.max(0, time - previous),
      reset = lastSerial !== game.serial
    lastSerial = game.serial
    previous = time
    shops.forEach((shop) => shop(t, night))
    follow(t, dt, reduced || reset)
    display.position.set(0.226, 1.39 + 0.067 * sin(3.4 * t), 0)
    display.rotation.y = -0.82 + 0.29 * cos(1.9 * t)
    showPet(t, night, tours.preview[0])
    preview.position.set(0.22, 1.48 + 0.05 * sin(3 * t), 0)
    preview.rotation.y = 0.62 * sin(t * 2.2)
    preview.scale.setScalar(1.35)
    const worn = tours.style[1]
    ornaments.forEach((m, i) => {
      m.visible = i === 2 * tours.preview[1] + +night
      equipped[i].visible = i === 2 * worn + +night
    })
    pin.visible = tours.equipped.has(1)
    if (!pin.visible) {
      trail.visible = false
      return
    }
    const a = p.gait.angle
    pin.position.copy(p.position)
    pin.position.x -= 0.225 * cos(a) + 0.14 * sin(a)
    pin.position.z += 0.225 * sin(a) - 0.14 * cos(a)
    pin.position.y += 0.937
    pin.scale.setScalar(0.55)
    pin.rotation.set(0.08 + 0.41 * Math.min(1, p.gait.speed / 7), a, 0.13 * sin(t * 7), 'YXZ')
    if (reduced) {
      trail.visible = false
      return
    }
    trail.material.color.set(worn ? (night ? 0xff58c8 : 0xff9892) : night ? 0x59edff : 0xffc955)
    for (let i = tail.length - 1; i >= 0; i--) {
      const fade = 1 - i / tail.length,
        pt = tail[i]
      if (!trail.visible || reset || !i) pt.copy(pin.position)
      else pt.lerp(tail[i - 1], Math.min(1, dt * 38))
      stamp.position.copy(pt)
      stamp.position.x += (worn ? 0.33 : 0.18) * sin(t * 3 + i * 0.81)
      stamp.position.y += 0.21 * sin(t * 5 + i * 0.56) - (worn ? 0.52 * (1 - fade) : 0)
      stamp.position.z += 0.11 * cos(t * 3.8 + i)
      stamp.rotation.set(t * 2 + i, t * 3 + i * 0.47, i + sin(t * 2))
      stamp.scale.set(fade, fade * (worn ? 1.9 : 1.18), fade * (worn ? 0.23 : 1))
      stamp.updateMatrix()
      trail.setMatrixAt(i, stamp.matrix)
    }
    trail.instanceMatrix.needsUpdate = true
    trail.visible = true
  }
}
