import * as T from 'three/webgpu'
import { extent } from './city-map'
import { cameraPosition, positionWorld, smoothstep, uniform } from 'three/tsl'

const { PI, sin, cos, max, abs } = Math
const tau = PI * 2
// The original pass was authored as the last 30 m of a 60 m half-map.
const setback = extent - 60
function randomStream(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}

// Each stamp shares its geometry, material and culling volume with its neighbours.
function stamp(group: T.Group, shape: T.BufferGeometry, material: T.Material, shadows = false) {
  const brush = new T.Object3D()
  const poses: T.Matrix4[] = []
  const colors: number[] = []
  function place(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
    pitch = 0,
    roll = 0,
  ) {
    brush.position.set(x, y, z)
    brush.scale.set(w, h, d)
    brush.rotation.set(pitch, yaw, roll, 'YXZ')
    brush.updateMatrix()
    poses.push(brush.matrix.clone())
    colors.push(color)
  }
  function finish() {
    if (!poses.length) return
    const mesh = new T.InstancedMesh(shape, material, poses.length)
    const color = new T.Color()
    poses.forEach((pose, i) => {
      mesh.setMatrixAt(i, pose)
      mesh.setColorAt(i, color.set(colors[i]))
    })
    mesh.castShadow = mesh.receiveShadow = shadows
    mesh.computeBoundingSphere()
    group.add(mesh)
  }
  return { place, finish }
}

function texture(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// A pair of narrow ink strokes sharing a spine, bent down at the tip.
function leaf() {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0, 0, 0.38, 0.105, 0.51, 0.36, 0.14, 0, 0.38, 0.105, -0.51, 1, -0.17, 0], 3),
  )
  g.setIndex([0, 2, 1, 2, 4, 1, 0, 3, 2, 2, 3, 4])
  g.computeVertexNormals()
  return g
}

function grove(group: T.Group, night: boolean) {
  const r = randomStream(194)
  const target = uniform(new T.Vector3())
  const v = cameraPosition.sub(target)
  const ray = positionWorld.sub(target).dot(v).div(v.dot(v).max(0.001)).clamp(0, 1)
  const d = target.add(v.mul(ray)).sub(positionWorld).length()
  const surface = new T.MeshLambertNodeMaterial({ side: T.DoubleSide, alphaTest: 0.5 })
  surface.opacityNode = smoothstep(0.58, 1.14, d)
  const lit = new T.MeshBasicNodeMaterial({ alphaTest: 0.5 })
  lit.opacityNode = surface.opacityNode
  const cane = stamp(group, new T.CylinderGeometry(0.79, 1, 1, 6), surface, true)
  const leaves = stamp(group, leaf(), surface, true)
  const lamp = stamp(group, new T.BoxGeometry(), lit)
  const bands = stamp(group, new T.CylinderGeometry(1, 1, 1, 5, 1, true), night ? lit : surface)
  const pebble = stamp(group, night ? new T.BoxGeometry() : new T.OctahedronGeometry(1), surface)
  const green = [0x65783f, 0x81973b, 0x476e49, 0x43663b, 0x92a43a, 0x55794a]
  const greenLeaf = [0x51853c, 0x48713c, 0x9cb634, 0xa7b950, 0x568540, 0x68852f, 0x355e35]
  const wires = [0x325074, 0x365f77, 0x215356, 0x35577b]
  const neons = [0x38dcbf, 0x5ce8ff, 0x4dbdee, 0xffb043]
  function clump(x: number, z: number, height: number, n: number) {
    for (let i = 0; i < n; i++) {
      const dir = r() * tau,
        dist = 0.36 * Math.sqrt(r())
      const x0 = x + dist * cos(dir),
        z0 = z - dist * sin(dir)
      const h = height * (0.57 + 0.47 * r()),
        radius = 0.048 + r() * 0.052
      const slope = (night ? 0.45 : 1) * (0.018 + r() * 0.163)
      const color = night ? wires[i % wires.length] : green[Math.floor(r() * green.length)]
      const glow = neons[i % neons.length]
      const dx = sin(slope) * cos(dir),
        dz = -sin(slope) * sin(dir)
      const stem = h * 0.5
      cane.place(color, x0 + stem * dx, stem * cos(slope), z0 + stem * dz, radius, h, radius, dir, 0, -slope)
      const count = Math.ceil(h / 0.83)
      for (let j = 1; j <= count; j++) {
        const y = (j * h) / count
        const bx = x0 + dx * y,
          bz = z0 + dz * y,
          by = y * cos(slope)
        const ring = radius * (1.1 - (0.15 * j) / count)
        bands.place(night ? glow : 0x28492c, bx, by, bz, ring, night ? 0.034 : 0.045, ring, dir, 0, -slope)
        if (night && j === count) {
          cane.place(0x1a2936, bx, by - 0.22, bz, 0.145, 0.45, 0.145, dir, 0, -slope)
          lamp.place(glow, bx, by + 0.1, bz, 0.132, 0.25, 0.132, dir, 0, -slope)
        }
        if (j < count * 0.47 || r() < 0.21) continue
        const angle = dir + j * 2.4
        if (night) {
          lamp.place(glow, bx + cos(angle) * 0.2, by, bz - sin(angle) * 0.2, 0.4, 0.038, 0.043, angle, 0, 0.12)
          lamp.place(glow, bx + cos(angle) * 0.4, by + 0.15, bz - sin(angle) * 0.4, 0.039, 0.27, 0.043, angle)
        } else {
          for (let k = -1; k <= 1; k++) {
            const a = angle + k * 0.44,
              length = 0.38 + 0.4 * r()
            leaves.place(
              greenLeaf[Math.floor(r() * greenLeaf.length)],
              bx,
              by,
              bz,
              length,
              length,
              0.09 + 0.08 * r(),
              a,
              r() - 0.5,
              0.45 * r(),
            )
          }
        }
      }
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        size = 0.22 + 0.16 * r()
      pebble.place(
        night ? 0x244155 : 0x5d764a,
        x + cos(a) * 0.44,
        0.04,
        z + sin(a) * 0.44,
        size,
        0.12 + r() * 0.22,
        size * 0.7,
        a,
      )
    }
  }
  // The taller stands follow the northern slope. Low clusters mark turns
  // and the two wire landings without filling the player's jump corridor.
  for (let i = 0; i < 17; i++) clump(-extent - 1 + i * ((extent - 16) / 16), -60.2 - r() * 1.8, 4.8 + 3.7 * r(), 5)
  for (let j = 0; j < 10; j++) clump(-extent - 0.8 - r(), -59.2 + 2.9 * j, 3.7 + 3.2 * r(), 5)
  for (const [x, z, h] of [
    [-56.55, -41.1, 4.6],
    [-51.9, -41.5, 3.3],
    [-48.4, -51.7, 5.2],
    [-54.16, -50.93, 4.3],
    [-38.83, -42.18, 4.6],
    [-32.18, -42.2, 3.7],
    [-37.77, -54.25, 4.8],
    [-30.16, -54.3, 5.6],
    [-24.76, -37.5, 3.8],
    [-19.67, -56.2, 4.6],
    [-14.13, -40.4, 4.3],
    [-5.4, -40, 3.6],
    [-11.87, -55.65, 4.4],
    [16.9, -42.45, 5.1],
  ])
    clump(x, z, h, 5)
  cane.finish()
  leaves.finish()
  bands.finish()
  lamp.finish()
  pebble.finish()
  return target
}

function sanctuary(group: T.Group, night: boolean) {
  const r = randomStream(716)
  const stone = new T.MeshStandardMaterial({ roughness: 0.83, metalness: night ? 0.27 : 0 })
  const lit = new T.MeshBasicMaterial()
  const block = stamp(group, new T.BoxGeometry(), stone, true)
  const strip = stamp(group, new T.BoxGeometry(), lit)
  const lamp = stamp(group, night ? new T.BoxGeometry() : new T.SphereGeometry(1, 8, 6), lit)
  const summit = stamp(group, night ? new T.BoxGeometry() : new T.DodecahedronGeometry(), stone)
  const mountain = [0x52645d, 0x6b7368, 0x59685d, 0x5c705c, 0x688070]
  const steel = [0x354557, 0x1c374d, 0x26394b, 0x334455]
  const glow = night ? 0x42fbff : 0xffcb71,
    amber = night ? 0xff4769 : 0xff6125
  // Broken skyline with a valley notch behind the temple. None of the
  // vertical scenery extends past the physical playfield boundary.
  for (let i = 0; i * 3 <= 2 * (extent + 6); i++) {
    const x = i * 3 - extent - 6
    if (abs(x - 42) < 5.3) continue
    const h = 4 + 12 * r() + 5 * abs(sin(0.115 * x))
    const width = 2.3 + r() * 3
    const z = -66 - 2 * r()
    if (night) {
      block.place(steel[i % steel.length], x, h * 0.5, z, width, h, 6.2)
      block.place(0x101e32, x, h, z, width + 0.31, 0.42, 6.42)
      strip.place(i % 3 ? glow : amber, x + width * 0.34, h * 0.5, z + 3.17, 0.142, h * 0.88, 0.092)
      for (let y = 1; y < h - 1; y += 0.91)
        if (r() < 0.6) strip.place(0x3f849c, x - 0.53, y, z + 3.16, width * 0.32, 0.14, 0.12)
    } else {
      summit.place(
        mountain[i % mountain.length],
        x,
        h * 0.16,
        z,
        width,
        h * 0.84,
        4,
        0.08 * r(),
        0,
        0.22 * r() - 0.11,
      )
      summit.place(0x456542, x, h * 0.24, z + 2.5, width * 0.86, h * 0.23, 1.75, 0.1)
    }
  }
  if (night) {
    for (const x of [37, 47]) {
      block.place(0x1f4057, x, 8, -62.8, 2.1, 16, 3.5)
      strip.place(glow, x, 8, -60.97, 0.21, 15, 0.09)
      for (let j = 0; j < 15; j++) block.place(0x4e6273, x, j, -61.5, 2.4, 0.28, 1.54)
    }
    block.place(0x172e44, 42, 14.3, -62.35, 11.4, 1.7, 2.9)
    for (let i = 0; i < 13; i++) strip.place(i % 2 ? amber : glow, 38.4 + i * 0.6, 14.3, -60.87, 0.31, 0.68, 0.084)
  } else {
    for (let i = 0; i < 12; i++) {
      const x = (i % 2 ? -1 : 1) * (4.86 + 0.8 * r())
      const h = 4.3 + r() * 10
      summit.place(mountain[i % 5], 42 + x, h * 0.12, -62 - r(), 1.35, h * 0.95, 1.7, r() * 0.34)
    }
  }
  // Receding pairs of way lamps outline the gate-to-temple axis.
  for (const side of [-1, 1])
    for (const z of [-34, -38.5, -42.65, -49.51]) {
      const x = side * (z === -49.51 ? 3 : 3.64)
      block.place(night ? 0x15283d : 0x635e4a, x, 0.16, z, 0.58, 0.32, 0.58)
      block.place(night ? 0x254f67 : 0x912d16, x, 0.87, z, 0.175, 1.52, 0.175)
      block.place(night ? 0x101e33 : 0x373e35, x, 1.45, z, 0.73, 0.11, 0.73)
      lamp.place(
        z === -49.51 ? amber : glow,
        x,
        1.77,
        z,
        night ? 0.36 : 0.26,
        night ? 0.6 : 0.33,
        night ? 0.36 : 0.26,
      )
      block.place(night ? 0x243d51 : 0x354244, x, 2.11, z, 0.8, 0.13, 0.8)
      block.place(night ? 0x446682 : 0x49545a, x, 2.215, z, 0.54, 0.1, 0.54)
      strip.place(amber, x, 2.365, z, 0.13, 0.17, 0.13, PI / 4)
    }
  // A solar crown behind the temple reads through the mist above its roof.
  const halo = new T.Group()
  halo.position.set(0, 8, -60.9)
  group.add(halo)
  for (const radius of [5.19, 5.48]) {
    const ring = new T.Mesh(new T.TorusGeometry(radius, 0.046, 4, 64), new T.MeshBasicMaterial({ color: glow }))
    halo.add(ring)
  }
  const ticks = stamp(halo, new T.BoxGeometry(), lit)
  for (let i = 0; i < 64; i++) {
    const a = (tau * i) / 64
    ticks.place(i % 8 ? glow : amber, 5.32 * sin(a), 5.32 * cos(a), 0, 0.083, i % 8 ? 0.18 : 1.33, 0.06, 0, 0, -a)
  }
  block.finish()
  strip.finish()
  summit.finish()
  lamp.finish()
  ticks.finish()
  return halo
}

export function northArt(scene: T.Scene, night: boolean) {
  const group = new T.Group()
  group.position.z = -setback
  scene.add(group)
  const forest = new T.Group(),
    cascade = new T.Group()
  group.add(forest, cascade)
  const target = grove(forest, night)
  const halo = sanctuary(group, night)
  const playFalls = waterfall(cascade, night)
  return (time: number, reduced: boolean, p?: T.Vector3) => {
    if (p) target.value.copy(p).y += 0.92
    const t = reduced ? 0 : time
    // The spray is small at distance. Only update its instance buffer on
    // the northeast approach, leaving the skyline behind the other streets.
    forest.visible = !p || p.z < 16 - setback
    cascade.visible = !p || (p.x > -14 && p.z < -1 - setback)
    if (cascade.visible) playFalls(t)
    halo.rotation.z = t * (night ? 0.081 : 0.025)
  }
}

// The ribbons loop vertically. Two speeds, narrow streaks and a clear vertical
// tint separate the falling water from its slower horizontal reflection.
function waterfall(group: T.Group, night: boolean) {
  const r = randomStream(1041)
  const basin = texture(1024, 512, (c) => {
    const ink = c.createRadialGradient(512, 180, 30, 512, 180, 452)
    ink.addColorStop(0, night ? '#70fdff' : '#fdffff')
    ink.addColorStop(0.27, night ? '#43b5cd' : '#83d8ce')
    ink.addColorStop(0.66, night ? '#184485' : '#338986')
    ink.addColorStop(1, night ? '#142a55' : '#266665')
    c.fillStyle = ink
    c.fillRect(0, 0, 1024, 512)
    for (let i = 0; i < 2800; i++) {
      const x = r() * 1024,
        y = r() * 512
      c.fillStyle = i % 4 ? '#d4ffff32' : '#1732424d'
      c.fillRect(x, y, 5 + 25 * r(), 1 + r() * 2.6)
    }
    c.save()
    c.globalCompositeOperation = 'destination-in'
    c.translate(512, 0)
    c.scale(1, 0.88)
    const fade = c.createRadialGradient(0, 0, 0, 0, 0, 510)
    fade.addColorStop(0.64, 'white')
    fade.addColorStop(1, '#ffffff00')
    c.fillStyle = fade
    c.fillRect(-512, 0, 1024, 590)
    c.restore()
  })
  const pool = new T.Mesh(
    new T.PlaneGeometry(11.2, 6.4).rotateX(-PI * 0.5),
    new T.MeshBasicMaterial({ map: basin, transparent: true, depthWrite: false }),
  )
  pool.position.set(42, 0.009, -57.14)
  pool.renderOrder = -1
  group.add(pool)
  const ripples = Array.from({ length: 4 }, () => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.964, 1, 44, 1, 0, PI).rotateX(PI * 0.5),
      new T.MeshBasicMaterial({
        color: night ? 0x6de5ff : 0xc3fbfc,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
      }),
    )
    ring.position.set(42, 0.024, -60)
    group.add(ring)
    return ring
  })
  const ribbons = [0, 1].map((layer) => {
    const flow = texture(512, 1024, (c) => {
      const widths = night ? [0, 6, 12, 16, 22, 30, 38, 44, 50] : [0, 11, 14, 18, 23, 25, 28, 39, 50]
      for (let j = 0; j < widths.length - 1; j += 2) {
        const x = widths[j] * 10 + 5,
          w = (widths[j + 1] - widths[j]) * 10
        const fade = c.createLinearGradient(x, 0, x + w, 0)
        const edge = night ? '#1478cd00' : '#d4ead600'
        fade.addColorStop(0, edge)
        fade.addColorStop(0.18, night ? '#24b5e9' : '#a2d3cd')
        fade.addColorStop(0.69, night ? '#67effe' : '#f2fef9')
        fade.addColorStop(1, edge)
        if (!layer) {
          c.fillStyle = fade
          c.fillRect(x, 0, w, 1024)
        }
        for (let i = 0; i < w * 1.65; i++) {
          const px = x + w * r(),
            y = r() * 1024,
            h = 20 + r() * 157
          c.fillStyle = night ? (i % 6 ? '#8ceeff8b' : '#e558c288') : i % 4 ? '#f8ffff6e' : '#bfead745'
          c.fillRect(px, y, 1.1 + r() * 1.9, h)
          if (y + h > 1024) c.fillRect(px, y - 1024, 1.4, h)
        }
      }
    })
    flow.wrapT = T.RepeatWrapping
    const wall = new T.PlaneGeometry(8.8, 14, 15, 17)
    const p = wall.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        height = p.getY(i) + 7
      const bulge = night ? 0 : Math.pow(height / 14, 2) * 0.72 + Math.sin(0.66 * height + x * 0.45) * 0.112
      p.setXYZ(i, x * (night ? 1 : 1 - (0.082 * height) / 14), height, -bulge)
    }
    const sheet = new T.Mesh(
      wall,
      new T.MeshBasicMaterial({
        map: flow,
        transparent: true,
        depthWrite: false,
        opacity: layer ? 0.74 : 1,
        blending: layer ? T.AdditiveBlending : T.NormalBlending,
        side: T.DoubleSide,
      }),
    )
    sheet.material.forceSinglePass = true
    sheet.position.set(42, 0, -60.29 + 0.195 * layer)
    sheet.renderOrder = layer
    group.add(sheet)
    return flow
  })
  const mist = texture(112, 112, (c) => {
    const glow = c.createRadialGradient(56, 56, 4, 56, 56, 56)
    glow.addColorStop(0, '#ffffffdc')
    glow.addColorStop(0.31, '#ffffff85')
    glow.addColorStop(1, '#ffffff00')
    c.fillStyle = glow
    c.fillRect(0, 0, 112, 112)
  })
  const spray = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: mist,
      color: night ? 0x64dfff : 0xe3fdfa,
      opacity: 0.42,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    }),
    44,
  )
  const tmp = new T.Object3D()
  const drift = Array.from({ length: spray.count }, () => ({ x: 38.5 + 7 * r(), life: r(), size: 0.7 + r() * 2 }))
  spray.boundingSphere = new T.Sphere(new T.Vector3(42, 1, -59.2), 7)
  spray.instanceMatrix.setUsage(T.DynamicDrawUsage)
  spray.renderOrder = 2
  group.add(spray)
  return (t: number) => {
    ribbons[0].offset.y = t * 0.47
    ribbons[1].offset.y = t * 0.76
    ripples.forEach((ring, i) => {
      const phase = (t * 0.46 + i * 0.25) % 1
      ring.scale.set(2.8 + phase * 2, 1, 0.3 + phase * 4.23)
      ring.material.opacity = 0.64 * (1 - phase)
    })
    drift.forEach(({ x, life, size }, i) => {
      const f = (t * 0.68 + life) % 1
      const w = (0.6 + sin(f * PI)) * size
      tmp.position.set(x + 0.32 * cos(i + f * 3), 0.1 + f * 1.51, -59.92 + f * 1.14)
      tmp.rotation.x = -0.4
      tmp.scale.set(w, w * 0.69, 1)
      tmp.updateMatrix()
      spray.setMatrixAt(i, tmp.matrix)
    })
    spray.instanceMatrix.needsUpdate = true
  }
}
