// Shared scale, different urban material palettes. Nothing here participates
// in navigation: the canal, roads and both layers of scenery follow city-map.
import * as T from 'three/webgpu'
import { cameraPosition, positionWorld, smoothstep, uniform } from 'three/tsl'
import { bridgeDecks, courtsInlay, standards } from './city-inlay'
import { extent, sites } from './city-map'

const { sin, cos, PI, pow, max, min, abs } = Math
const tau = PI * 2
const span = extent * 2
const oldTown = 30
const outskirts = extent - oldTown
const northLamp = 14 - extent
const ferryLamp = extent - 10
const portLamp = extent - 14
const approachLights = [46, 52, 58, 64, 70]
type Ctx = CanvasRenderingContext2D
type Rand = () => number
function seeded(n: number) {
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) | 0
    return (n >>> 0) / 4294967296
  }
}
function canvas(w: number, h: number, paint: (c: Ctx) => void) {
  const image = document.createElement('canvas')
  image.width = w
  image.height = h
  const ctx = image.getContext('2d')!
  paint(ctx)
  const map = new T.CanvasTexture(image)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function brush(c: Ctx, x: number, y: number, size: number, tone: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, size)
  g.addColorStop(0, tone)
  g.addColorStop(1, tone.slice(0, 7) + '00')
  c.fillStyle = g
  c.fillRect(x - size, y - size, size * 2, size * 2)
}

function stipple(c: Ctx, r: Rand, strength: number) {
  const { width: w, height: h } = c.canvas
  const im = c.getImageData(0, 0, w, h),
    d = im.data
  let fleck = 0
  for (let i = 0; i < d.length; i += 4) {
    fleck = 0.46 * fleck + (r() - 0.5) * strength
    for (let j = 0; j < 3; j++) d[i + j] += fleck
  }
  c.putImageData(im, 0, 0)
}

// Pavers are individually weathered before the micro-grain pass. The same
// tile coordinates run under the curb stones on either side of the river.
function paving(night: boolean) {
  const r = seeded(342)
  const p = canvas(1024, 1024, (c) => {
    c.fillStyle = night ? '#101826' : '#685e52'
    c.fillRect(0, 0, 1024, 1024)
    for (let j = 0; j < 16; j++)
      for (let i = -1; i < 8; i++) {
        const x = i * 128 + (j % 2) * 64,
          y = j * 64
        const a = r() * 4,
          b = r() * 3,
          v = night ? 22 + r() * 8 : 62 + r() * 13
        const gr = c.createLinearGradient(x, y, x + 1, y + 64)
        gr.addColorStop(0, night ? '#738198' : '#f3dfbf')
        gr.addColorStop(0.036, night ? 'hsl(216 19% ' + v + '%)' : 'hsl(33 19% ' + v + '%)')
        gr.addColorStop(0.96, night ? 'hsl(216 17% ' + (v - 5) + '%)' : 'hsl(35 16% ' + (v - 4) + '%)')
        gr.addColorStop(1, night ? '#243948' : '#8b7761')
        c.fillStyle = gr
        c.beginPath()
        c.moveTo(x + 1 + a, y + 1)
        c.lineTo(x + 126 - b, y + 1)
        c.lineTo(x + 127, y + 2 + b)
        c.lineTo(x + 127, y + 61 - a)
        c.lineTo(x + 126 - a, y + 63)
        c.lineTo(x + 2 + b, y + 63)
        c.lineTo(x + 1, y + 62 - b)
        c.lineTo(x + 1, y + 2 + a)
        c.closePath()
        c.fill()
        c.strokeStyle = night ? '#bccddb5a' : '#fff9e883'
        c.lineWidth = 1.3
        c.stroke()
        if (night) {
          c.fillStyle = '#071a25ba'
          if (!(i % 2 || j % 2)) {
            for (let u = 0; u < 6; u++) c.fillRect(x + 8 + u * 4, y + 5, 2, 10)
            c.fillStyle = '#ffdd7daa'
            c.fillRect(x + 8, y + 19, 24, 1)
          } else if (r() > 0.6) {
            c.fillRect(x + 5, y + 6, 3, 3)
            c.fillRect(x + 120, y + 6, 3, 3)
          }
        } else if (r() > 0.72) {
          c.beginPath()
          c.moveTo(x + 63, y)
          for (let n = 1; n < 6; n++) c.lineTo(x + 62 + (a - 2) * n * 3 + r() * 9, y + n * (2 + b))
          c.strokeStyle = '#53443c77'
          c.lineWidth = 0.85
          c.stroke()
        }
      }
    for (let i = 0; i < 2500; i++) {
      const size = 3 + 55 * r() ** 3
      brush(c, 1024 * r(), 1024 * r(), size, r() > 0.4 ? '#161a201c' : '#fffccd22')
    }
    for (let i = 0; i < 35000; i++) {
      c.fillStyle = r() > 0.5 ? '#0d171c22' : '#fcfff331'
      c.fillRect(r() * 1024, r() * 1024, 1 + r() * 2, r() * 1.7 + 0.5)
    }
    stipple(c, r, night ? 16 : 24)
  })
  p.wrapS = p.wrapT = T.RepeatWrapping
  return p
}

function ripples(night: boolean, caustics: boolean) {
  const r = seeded(352)
  const p = canvas(2048, 512, (c) => {
    if (!caustics) {
      const g = c.createLinearGradient(0, 0, 0, 512)
      const colors = night
        ? ['#0a121a', '#12354b', '#14435e', '#122d44', '#060f1c']
        : ['#1d3f40', '#397476', '#76b2a4', '#50887d', '#163b36']
      colors.forEach((v, i) => g.addColorStop(i * 0.25, v))
      c.fillStyle = g
      c.fillRect(0, 0, 2048, 512)
    }
    for (let i = 0; i < 23500; i++) {
      const y = 512 * r(),
        x = 2048 * r(),
        s = pow(r(), 2)
      const u = x + 22 * sin(y * 0.078) + 8 * sin(y * 0.2)
      const reflection = pow(0.5 + 0.5 * sin(u * 0.021), 12)
      if (caustics) {
        const neon = sin(u * 0.01) > 0 ? '#ff3678' : '#00eeff'
        c.fillStyle = night ? neon : r() > 0.8 ? '#ffcb69' : '#ecfffc'
        c.globalAlpha = r() * 0.12 + reflection * (0.12 + r() * 0.72)
      } else {
        c.globalAlpha = r() * 0.22
        c.fillStyle = r() > 0.62 ? (night ? '#6eb8dd' : '#d8fef0') : '#021c38'
      }
      const length = 2 + s * 27
      c.fillRect(x, y, length, 0.5 + 2 * r())
      if (x + length > 2048) c.fillRect(x - 2048, y, length, 1)
    }
    c.globalAlpha = 1
  })
  p.wrapS = T.RepeatWrapping
  p.repeat.x = span / 20
  return p
}

function skyTexture(night: boolean) {
  const r = seeded(543)
  return canvas(2048, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512)
    const palette = night
      ? ['#050a23', '#101a36', '#273c5a', '#20516c', '#20516c']
      : ['#4f91b4', '#91bdd1', '#ffe0b5', '#f5d7aa', '#f5d7aa']
    palette.forEach((col, i) => g.addColorStop([0, 0.39, 0.67, 0.84, 1][i], col))
    c.fillStyle = g
    c.fillRect(0, 0, 2048, 512)
    if (night) {
      for (let i = 0; i < 2500; i++) {
        c.fillStyle = 'rgba(185,225,254,' + r() * 0.6 + ')'
        c.fillRect(r() * 2048, r() * 300, 1.25, 1.25)
      }
    } else {
      for (let i = 0; i < 53; i++) {
        const x = r() * 2048,
          y = 135 + 190 * r()
        c.save()
        c.translate(x, y)
        c.scale(1, 0.39)
        const size = 20 + 45 * r()
        const tint = y < 205 ? '#fff8de50' : '#fff0cd72'
        for (let n = 0; n < 10; n++) {
          const dx = (r() - 0.5) * 180,
            dy = (r() - 0.5) * size
          for (let d = -1; d <= 1; d++) brush(c, dx + d * 2048, dy, size * (0.5 + r()), tint)
        }
        c.restore()
      }
    }
    brush(c, 841, 299, 147, night ? '#be54834b' : '#fff2adca')
    c.beginPath()
    c.arc(841, 299, night ? 9 : 15, 0, tau)
    c.fillStyle = night ? '#a7dcff' : '#fffbd7'
    c.fill()
  })
}

// Shared shadowed mesh batches. Geometry is immutable, so build instance
// matrices just once. Materials with a white base accept a per-instance tint.
function batch(scene: T.Scene, shape: T.BufferGeometry, mat: T.Material, cast = false, receive = false) {
  const list: { matrix: T.Matrix4; tint: T.Color }[] = []
  const t = new T.Object3D()
  function push(color: string) {
    t.updateMatrix()
    list.push({ matrix: t.matrix.clone(), tint: new T.Color(color) })
  }
  function at(
    color: string,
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
    t.position.set(x, y, z)
    t.scale.set(w, h, d)
    t.rotation.set(pitch, yaw, roll, 'YXZ')
    push(color)
  }
  function branch(color: string, p: T.Vector3, q: T.Vector3, radius: number) {
    const step = q.clone().sub(p)
    t.position.lerpVectors(p, q, 0.5)
    t.scale.set(radius, step.length(), radius)
    t.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), step.normalize())
    push(color)
  }
  function end() {
    if (!list.length) return
    const m = new T.InstancedMesh(shape, mat, list.length)
    list.forEach(({ matrix, tint }, i) => {
      m.setMatrixAt(i, matrix)
      m.setColorAt(i, tint)
    })
    m.castShadow = cast
    m.receiveShadow = receive
    scene.add(m)
    list.length = 0
  }
  return { at, end, branch }
}

// Clustered leaf sprays keep a serrated edge in silhouette even from below.
// Large and small lobes use the same alpha-tested print with natural variations.
function canopyMap() {
  const r = seeded(154)
  return canvas(256, 256, (c) => {
    for (let i = 0; i < 630; i++) {
      const a = r() * tau,
        d = pow(r(), 0.68),
        x = 128 + cos(a) * 104 * d,
        y = 130 + sin(a) * 97 * d
      c.save()
      c.translate(x, y)
      c.rotate(a + sin(i * 8))
      c.scale(0.46 + r() * 0.64, 0.48 + r() * 0.74)
      const l = 49 + r() * 47
      c.fillStyle = 'hsl(35 35% ' + l + '%)'
      c.beginPath()
      for (let j = 0; j <= 10; j++) {
        const t = -2.1 + (4.2 * j) / 10
        const b = j % 2 ? 4 : r() * 9 + 11
        c.lineTo(cos(t) * b, sin(t) * b * 0.84)
      }
      c.lineTo(-4, 0)
      c.closePath()
      c.fill()
      c.restore()
    }
  })
}

// Branches stay outside jump arcs and approach paths. These sparse gardens
// widen the space between the town gates and landmarks without adding walls.
const plantings = [
  [6.7, -34, 6.4, 1],
  [5.3, -42.7, 5.8, 2],
  [5.3, -51.7, 5.2, 1],
  [14, -44, 4.5, 2],
  [20.5, -51, 6.3, 0],
  [29, -36.8, 5.4, 1],
  [39, -45, 5.2, 2],
  [47, -48.4, 3.9, 2],
  [55.7, -39, 6, 0],
  [65, -40.3, 5, 1],
  [64.5, -63.8, 5.3, 0],
  [76, -55, 6.3, 2],
  [81, -77.7, 4.3, 1],
  [53.9, -22, 5.2, 2],
  [53.7, -6.2, 5.7, 1],
  [30.6, 6.9, 5.75, 0],
  [45.94, -7.8, 5.27, 1],
  [30.84, -5.6, 4.7, 0],
  [15.67, -5.98, 4.96, 1],
  [47.8, 8.9, 5.9, 0],
  [32.8, 16.5, 4.7, 1],
  [47.7, 17.7, 4.3, 1],
  [81.4, 15.6, 5.1, 2],
  [11.8, 36.3, 5.4, 0],
  [14.4, 44, 6.1, 0],
  [24.3, 40.3, 5.1, 2],
  [6.7, 50, 5.6, 1],
  [25, 51.7, 5.8, 1],
  [5.8, 58, 5.3, 1],
  [5.6, 66.5, 4.9, 0],
  [36.7, 31, 5.6, 2],
  [47.6, 46, 6.1, 2],
  [43, 62.6, 5.3, 1],
  [57.4, 54.2, 4.9, 2],
  [63, 68, 6.1, 0],
  [76.6, 56, 5.2, 1],
  [78, 77.8, 6.6, 2],
  [47, 80, 5.6, 0],
]
function canPlant(x: number, z: number) {
  return !sites.some((s) => abs(s.x - x) < s.w * 0.5 + 1.4 && abs(s.z - z) < s.d * 0.5 + 1.4)
}

function grove(scene: T.Scene, night: boolean) {
  const r = seeded(751)
  const branch = batch(
    scene,
    new T.CylinderGeometry(0.64, 1, 1, 6),
    new T.MeshStandardMaterial({ roughness: 1 }),
    true,
    true,
  )
  const leavesMat = new T.MeshLambertNodeMaterial({
    map: canopyMap(),
    side: T.DoubleSide,
    alphaTest: 0.41,
    emissive: night ? 0x33031e : 0x170600,
  })
  // Gently dissolve foliage on the viewing ray to protect the player's
  // silhouette. Distance is measured along the camera-to-character segment.
  const target = uniform(new T.Vector3())
  const v = cameraPosition.sub(target)
  const t = positionWorld.sub(target).dot(v).div(v.dot(v).max(0.01)).clamp(0, 1)
  const gap = target.add(v.mul(t)).sub(positionWorld).length()
  leavesMat.opacityNode = smoothstep(0.87, 1.58, gap)
  const crown = batch(scene, new T.PlaneGeometry(1, 1), leavesMat, true, false)
  const maple = new T.Shape()
  const leafOutline = [
    [-0.48, 0],
    [-0.28, -0.04],
    [-0.34, -0.33],
    [-0.12, -0.24],
    [-0.08, -0.49],
    [0.06, -0.23],
    [0.29, -0.31],
    [0.21, -0.11],
    [0.55, 0],
    [0.21, 0.11],
    [0.29, 0.31],
    [0.06, 0.23],
    [-0.08, 0.49],
    [-0.12, 0.24],
    [-0.34, 0.33],
    [-0.28, 0.04],
  ]
  leafOutline.forEach(([x, y], i) => (i ? maple.lineTo(x, y) : maple.moveTo(x, y)))
  maple.closePath()
  const fallen = batch(
    scene,
    night ? new T.PlaneGeometry() : new T.ShapeGeometry(maple),
    new T.MeshLambertMaterial({ side: T.DoubleSide, emissive: night ? 0x152232 : 0x210702 }),
    false,
    true,
  )
  const tuft = batch(scene, new T.ConeGeometry(0.54, 1, 3), new T.MeshLambertMaterial(), false, true)
  const colors = night
    ? [
        ['#fb76ce', '#e852ac', '#bc3590', '#ff9ca0'],
        ['#79ebeb', '#13aaca', '#439cb9', '#23fefa'],
      ]
    : [
        ['#f84913', '#eb6121', '#c82310', '#ff8937'],
        ['#e08f12', '#ffbb22', '#ffe766', '#cf5424'],
        ['#99b733', '#75981e', '#456633', '#c8c940'],
      ]
  function tree(x: number, z: number, h: number, variety: number, flair: number, full = true) {
    const bark = night ? '#293454' : '#634333',
      leaves = colors[variety % colors.length]
    const shade = () => leaves[Math.floor(r() * leaves.length)]
    const v = (a: number, b: number, c: number) => new T.Vector3(x + a * h, h * b, z + c * h)
    const a = v(0, -0.02, 0),
      b = v(flair * 0.045, 0.27, 0.03),
      c = v(-flair * 0.01, 0.5, 0.04),
      d = v(flair * 0.08, 0.76, 0.003)
    branch.branch(bark, a, b, 0.038 * h)
    branch.branch(bark, b, c, 0.031 * h)
    branch.branch(bark, c, d, 0.025 * h)
    for (let i = 0; i < (full ? 15 : 8); i++) {
      const angle = i * 2.4,
        level = i / 15,
        length = 0.25 + 0.22 * r() - 0.13 * level
      const s = level < 0.43 ? c : d
      const p = v(cos(angle) * length * 0.39 + flair * 0.07, 0.55 + 0.37 * level, sin(angle) * length * 0.52)
      const tip = v(
        cos(angle) * length + 0.08 * flair,
        0.59 + 0.37 * level + r() * 0.12,
        sin(angle) * length * 0.82,
      )
      branch.branch(bark, s, p, 0.015 * h)
      branch.branch(bark, p, tip, 0.009 * h)
      for (let i = 0; i < (full ? 6 : 4); i++) {
        const t = angle + i * 1.884,
          w = h * (0.24 + r() * 0.175)
        crown.at(
          shade(),
          tip.x + cos(t) * w * 0.27,
          tip.y + r() * 0.1 * h,
          tip.z + sin(t) * w * 0.26,
          w * 1.27,
          w * 0.81,
          1,
          t,
          -0.47 - r() * 1.22,
          (r() - 0.5) * 0.65,
        )
      }
    }
    if (!full) return
    for (let i = 0; i < 155; i++) {
      const t = tau * r(),
        dist = h * r() * 0.73
      const px = x + cos(t) * dist,
        pz = z + sin(t) * dist
      const size = 0.033 + r() ** 1.4 * 0.09
      fallen.at(
        shade(),
        px,
        pz > 10 && pz < 15 ? -0.035 : 0.012 + 0.003 * r(),
        pz,
        size,
        0.56 * size,
        1,
        r() * PI,
        -PI / 2,
      )
    }
  }
  // Keep the landing chain clear. The canal's maples frame the opening shot.
  tree(-5.85, 10.13, 5.54, 0, -1)
  tree(6.86, 15.25, 4.73, 1, 1)
  tree(-13.6, 15.18, 4.06, 2, -1)
  tree(21.4, 9.94, 5.9, 0, 1)
  tree(-25.4, 15.23, 5.44, 1, 1)
  tree(27.2, 15.26, 4.6, 2, -1)
  tree(-18.28, -18.9, 5.6, 0, -1)
  tree(-27.76, -7.8, 4.4, 1, 1)
  tree(27.1, -11, 5.86, 0, -1)
  tree(-4.15, -26.21, 6.1, 2, -1)
  // Pair two smaller crowns beside the north entrance. Keep the
  // duelling ring and the main thoroughfare completely open.
  tree(-5.9, -8.2, 4.8, 1, -1)
  tree(5.7, -7.64, 5.54, 0, 1)
  tree(-24.36, -1.78, 4.2, 0, -1)
  tree(12.84, -10, 4.05, 1, 1)

  // Receding pairs leave the road centre and the two main bridge sightlines clear.
  // Sparse, smaller crowns behind the first row keep the routes visible on approach.
  for (const side of [-1, 1]) {
    for (const [offset, z, h, variety] of plantings) {
      const x = side * offset
      if (canPlant(x, z)) tree(x, z, h, variety + (side === 1 ? 1 : 0), side, h > 5.5)
    }
  }
  for (let i = 0; i < 50; i++) {
    const angle = (tau * i) / 50
    const k = (extent + 9 + 6 * r()) / max(abs(cos(angle)), abs(sin(angle)))
    if ((sin(angle) < 0 && k * sin(angle) < 2 - extent) || abs(k * cos(angle)) < 24) continue
    tree(k * cos(angle), k * sin(angle), 4.75 + 4.15 * r(), i, 1, false)
  }
  const bridges = sites.filter((s) => s.kind === 'bridge')
  for (let i = 0; i < 310; i++) {
    const x = (r() - 0.5) * (span - 1),
      z = r() > 0.5 ? 10.1 : 14.88
    if (bridges.some((b) => abs(x - b.x) < b.w * 0.5 + 0.35)) continue
    for (let j = 0; j < 9; j++) {
      const h = 0.06 + r() ** 2 * 0.34
      tuft.at(
        night ? '#4970a9' : ['#adc648', '#6d872d', '#659343'][j % 3],
        x + (r() - 0.5) * 0.52,
        h * 0.5 - 0.052,
        z + (r() - 0.5) * 0.14,
        0.045,
        h,
        0.035,
        r() * 6,
        r() - 0.5,
        r() - 0.5,
      )
    }
  }
  if (!night) {
    for (const [cx, cz] of [
      [-5.9, -8.2],
      [5.7, -7.64],
      [-23.8, -1.78],
      [12.84, -10],
      [-16.2, -1.76],
      [-21.3, 1.7],
      [-5.25, 5.65],
      [5, 5.2],
    ]) {
      for (let i = 0; i < 90; i++) {
        const x = cx + 5 * (r() - 0.5),
          z = cz + 4 * (r() - 0.5) + 0.4 * sin(x * 2)
        const y = abs(x) < 4.97 && abs(z) < 4.97 ? 0.196 : 0.012
        const size = 0.069 + r() * 0.117
        fallen.at(colors[i % 2][i % 4], x, y + r() * 0.003, z, size, size * 0.88, 1, 6 * r(), -PI / 2)
      }
    }
    // Wind eddies gather leaves in loose streaks on the leeward sides.
    for (const origin of [-39, 39])
      for (const j of [-1, 1]) {
        const side = Math.sign(origin) * j
        for (let k = 0; k < 260; k++) {
          const span = r() ** 1.6 * 7.4
          const angle = 1.14 + 0.98 * r()
          const x = origin + side * (7.2 - span * 0.89) + (r() - 0.5) * 3.8
          const z = -j * (6.67 - Math.sin(span * 0.84) * 0.9) + (r() - 0.5) * 2.28
          const size = 0.092 + r() * 0.147
          fallen.at(
            ['#ba4314', '#db6d09', '#eb9e27', '#9d2f17'][k % 4],
            x,
            0.007 + 0.003 * r(),
            z,
            size * (0.75 + r() * 0.35),
            size * 0.84,
            1,
            angle + 4 * r(),
            -Math.PI / 2,
          )
        }
      }
  }
  branch.end()
  crown.end()
  fallen.end()
  tuft.end()
  return { maple, target }
}

function panorama(scene: T.Scene, night: boolean) {
  const skyMesh = new T.Mesh(
    new T.CylinderGeometry(194, 194, 218, 96, 1, true),
    new T.MeshBasicMaterial({
      side: T.BackSide,
      fog: false,
      map: skyTexture(night),
      depthWrite: false,
    }),
  )
  skyMesh.position.set(0, 60, 0)
  skyMesh.renderOrder = -100
  scene.background = new T.Color(night ? 0x122033 : 0xb8d5e0)
  scene.add(skyMesh)
  if (!night) {
    // Circumferential strata form overlapping karst ridgelines. Atmospheric
    // perspective is baked into vertex colours, independent of lens distance.
    const r = seeded(215)
    for (let ring = 0; ring < 3; ring++) {
      const vertices: number[] = [],
        color: number[] = [],
        indices: number[] = []
      const planes = 412,
        levels = 10
      const low = new T.Color(['#b5b9a9', '#c7cbbc', '#e7d7bf'][ring])
      const high = new T.Color(['#77918c', '#98a6a9', '#abc0bc'][ring])
      const base = [137, 161, 184][ring]
      for (let i = 0; i <= planes; i++) {
        const a = ((i % planes) * tau) / planes
        const summit =
          19 +
          ring * 10 +
          4 * sin(a * 5 + ring * 3) +
          4 * cos(a * 12 + 3 * ring) +
          9 * pow(abs(cos(a * 7 + ring)), 5) +
          3 * sin(37 * a) +
          r()
        for (let j = 0; j <= levels; j++) {
          const f = j / levels
          const rough = (r() - 0.5) * 2
          const radius = base - 7 + 7 * pow(f, 0.52) + 3 * sin(12 * a) + rough
          const h = (summit + rough) * f - 4
          vertices.push(radius * sin(a), h, -radius * cos(a) + 12 * pow(max(0, -cos(a)), 8))
          const col = low
            .clone()
            .lerp(high, 0.2 + 0.77 * f)
            .multiplyScalar(0.94 + 0.2 * sin(39 * a) + 0.07 * r())
          color.push(col.r, col.g, col.b)
          if (i > 0 && j > 0) {
            const n = i * (levels + 1) + j,
              m = n - levels - 1
            indices.push(n, m, n - 1, m, m - 1, n - 1)
          }
        }
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
      g.setIndex(indices)
      scene.add(
        new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, fog: false, side: T.DoubleSide })),
      )
    }
    // Curved broad eaves with ridge, crown and cantilevered tips.
    const spire = batch(scene, new T.CylinderGeometry(0.54, 1, 1, 6), new T.MeshLambertMaterial())
    const stories = batch(scene, new T.CylinderGeometry(0.87, 1, 1, 8), new T.MeshLambertMaterial())
    const panes = batch(scene, new T.BoxGeometry(), new T.MeshBasicMaterial())
    for (const [x, z, storeys, h] of [
      [-19, -105, 7, 26],
      [100, -28, 6, 21],
      [34, 108, 4, 18],
      [-102, 25, 5, 17],
      [-98, -29, 6, 20],
      [103, 18, 6, 23],
    ]) {
      for (let level = 0; level < storeys; level++) {
        const step = (h - 3) / storeys,
          y = 3 + level * step,
          rad = 2.34 - (1.2 * level) / storeys
        stories.at('#b8683b', x, y, z, rad, step, rad, PI / 8)
        spire.at('#2b3636', x, y + step * 0.46, z, rad * 1.48, step * 0.31, rad * 1.48)
        stories.at('#402929', x, y + step * 0.25, z, rad * 1.33, step * 0.09, rad * 1.33)
        for (let k = 0; k < 8; k++) {
          const a = (k * PI) / 4
          panes.at(
            '#644237',
            x + cos(a) * rad * 0.89,
            y,
            z + sin(a) * rad * 0.89,
            rad * 0.45,
            step * 0.32,
            rad * 0.28,
            -a,
          )
        }
      }
      spire.at('#bc782d', x, h + 1.4, z, 0.16, 3, 0.16)
      stories.at('#7e582d', x, h + 0.22, z, 0.54, 0.34, 0.54)
    }
    spire.end()
    stories.end()
    panes.end()
    return () => {}
  }
  const r = seeded(336)
  const grid = canvas(256, 1024, (c) => {
    c.fillStyle = '#131f39'
    c.fillRect(0, 0, 256, 1024)
    const warms = ['#b77865', '#fcdf93', '#e82466', '#6ecdf2', '#2a70a1', '#509fb2', '#66daff']
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) {
        c.fillStyle = '#061227'
        c.fillRect(i * 16, 0, 4, 1024)
      }
      for (let j = 0; j < 80; j++) {
        if (j % 8 === 0) {
          c.fillStyle = '#081932'
          c.fillRect(i * 16, j * 12.8, 16, 3)
        }
        c.globalAlpha = 0.42 + r() * 0.55
        c.fillStyle = r() > 0.75 ? warms[Math.floor(r() * warms.length)] : '#233d5d'
        c.fillRect(i * 16 + 5, j * 12.8 + 3, 8, 6)
      }
    }
    c.globalAlpha = 1
    c.fillStyle = '#0b203a'
    c.fillRect(109, 0, 19, 1024)
    c.fillStyle = '#4684a1'
    c.fillRect(121, 0, 2, 1024)
  })
  const boxes = batch(scene, new T.BoxGeometry(), new T.MeshBasicMaterial({ map: grid, fog: false }))
  const shells = batch(scene, new T.BoxGeometry(), new T.MeshStandardMaterial({ metalness: 0.27 }))
  const lines = batch(scene, new T.BoxGeometry(), new T.MeshBasicMaterial({ fog: false }))
  const light = ['#ec3976', '#1fdfed', '#f87940', '#ce71fa', '#3ba6fc']
  for (let i = 0; i < 108; i++) {
    const a = i * 2.39996
    const k = (extent + 23 + 23 * r()) / max(abs(cos(a)), abs(sin(a)))
    const x = k * cos(a),
      z = k * sin(a),
      h = 13 + 62 * r() ** 1.6,
      w = 4 + r() * 10,
      d = 6 + r() * 9
    const tint = light[i % light.length]
    boxes.at('#ffffff', x, h * 0.5, z, w, h, d)
    shells.at('#233149', x, h + 0.1, z, w + 0.38, 0.67, d + 0.38)
    boxes.at('#b3c7d4', x, h + 0.8, z, w * 0.71, 1.7, d * 0.7)
    shells.at('#4d5d73', x, h + 2.7, z, 0.11, 3.7, 0.1)
    lines.at('#e73f6a', x, h + 4.65, z, 0.17, 0.32, 0.17)
    for (let n = 0; n < 3; n++) {
      const y = h * (0.32 + 0.19 * n)
      shells.at('#253c54', x, y, z, w + 0.53, 0.46, d + 0.43)
      if (r() > 0.6) lines.at(tint, x, y - 0.27, z, w + 0.35, 0.052, d + 0.38)
    }
    if (i % 4 === 0) lines.at(tint, x + w * 0.5, h * 0.62, z - d * 0.47, 0.06, h * 0.6, 0.12)
  }
  // Bent arterial tracks remain outside the playable street perimeter.
  const trains: T.Mesh[] = []
  for (let i = 0; i < 2; i++) {
    const path = new T.CatmullRomCurve3(
      [
        new T.Vector3(-116, 26, -106),
        new T.Vector3(-23, 22, -104),
        new T.Vector3(91, 21, -102),
        new T.Vector3(103, 18, -39),
        new T.Vector3(102, 18, 18),
        new T.Vector3(114, 22, 113),
      ].map((p) => p.applyAxisAngle(new T.Vector3(0, 1, 0), i * PI).add(new T.Vector3(0, -i * 6, 0))),
    )
    const route = new T.Mesh(
      new T.TubeGeometry(path, 72, 0.67, 6),
      new T.MeshStandardMaterial({ color: 0x33485b }),
    )
    scene.add(route)
    const rail = new T.Mesh(
      new T.TubeGeometry(path, 72, 0.085, 5),
      new T.MeshBasicMaterial({ color: 0x52e4ff }),
    )
    rail.position.y = -0.646
    scene.add(rail)
    for (let n = 0; n < 8; n++) {
      const q = path.getPointAt(n / 8)
      shells.at('#506071', q.x, q.y / 2, q.z, 0.7, q.y, 0.7)
      shells.at('#17263a', q.x, q.y - 1, q.z, 1.3, 2, 1.3)
    }
    const unit = new T.Mesh(
      new T.BoxGeometry(0.9, 0.43, 4),
      new T.MeshBasicMaterial({ color: i ? 0xffc039 : 0x3afff6 }),
    )
    scene.add(unit)
    unit.userData.path = path
    trains.push(unit)
  }
  boxes.end()
  shells.end()
  lines.end()
  const marquees = ['凌 空', '云 栖', '霓 安', '星 港', '天 枢', '霜 夜']
  const lettering = canvas(768, 512, (c) => {
    c.fillStyle = '#081322'
    c.fillRect(0, 0, 768, 512)
    for (let i = 0; i < 6; i++) {
      const x = i * 128
      c.save()
      c.strokeStyle = c.fillStyle = c.shadowColor = light[i % 5]
      c.shadowBlur = 17
      c.lineWidth = 5
      c.strokeRect(x + 6, 8, 116, 496)
      c.textAlign = 'center'
      c.font = '900 94px "Heiti SC",sans-serif'
      c.fillText(marquees[i][0], x + 64, 161)
      c.fillText(marquees[i][2], x + 64, 296)
      c.font = '800 15px Arial'
      c.fillText('N A  //  0' + (i + 1), x + 64, 350)
      for (let j = 0; j < 10; j++) c.fillRect(x + 29, 395 + j * 8, 70, 2 + r() * 2)
      c.restore()
    }
  })
  const ads = new T.MeshBasicMaterial({ map: lettering, fog: false, side: T.DoubleSide })
  for (const [i, [x, z, angle, h]] of [
    [-35, -103, 0, 17],
    [23, -102, 0, 15],
    [-99, 8, PI * 0.5, 16],
    [101, 8, -PI * 0.5, 13],
    [32, 103, PI, 15],
    [-99, -24, PI * 0.5, 20],
  ].entries()) {
    const banner = new T.PlaneGeometry(3.25, 13)
    const uv = banner.getAttribute('uv')
    for (let n = 0; n < 4; n++) uv.setX(n, (i + 0.006 + uv.getX(n) * 0.988) / 6)
    const sign = new T.Mesh(banner, ads)
    sign.position.set(x, h, z)
    sign.rotation.y = angle
    scene.add(sign)
  }
  return (t: number) => {
    trains.forEach((train, i) => {
      const d = (t * 0.125 + i * 0.5) % 1,
        path = train.userData.path as T.CatmullRomCurve3
      train.position.copy(path.getPointAt(d))
      train.position.y += 0.87
      train.lookAt(path.getTangentAt(d).add(train.position))
    })
  }
}

type Quarter = 'wood' | 'wharf' | 'ruins' | 'cloud'
// Each surface repeats at the same physical scale. Its finer grain lives in
// the material, while the larger cross-street paintings are baked only once.
function districtPavers(quarter: Quarter, night: boolean) {
  const wharf = quarter === 'wharf',
    woodland = quarter === 'wood',
    chalk = quarter === 'cloud'
  const r = seeded(822 + quarter.length)
  const map = canvas(640, 640, (c) => {
    const cols = wharf ? 4 : woodland ? 8 : chalk ? 5 : 6,
      rows = wharf ? 24 : woodland ? 8 : chalk ? 5 : 6
    const w = 640 / cols,
      h = 640 / rows
    const grout = night ? '#0b182c' : wharf ? '#624530' : woodland ? '#697057' : chalk ? '#8c9696' : '#806858'
    c.fillStyle = grout
    c.fillRect(0, 0, 640, 640)
    const palette = night
      ? wharf
        ? ['#253343', '#243444', '#303f50', '#2f4857']
        : woodland
          ? ['#214047', '#263944', '#244348', '#264550']
          : chalk
            ? ['#374660', '#334356', '#354a61', '#373e58']
            : ['#352e45', '#2c3344', '#393342', '#333848']
      : wharf
        ? ['#986d4b', '#9c7856', '#886446', '#a07e5e']
        : woodland
          ? ['#818675', '#898e7c', '#889084', '#959785']
          : chalk
            ? ['#c7c6bd', '#cfcbc0', '#b7bfbb', '#bcbdba']
            : ['#b59d83', '#b19577', '#b3a18a', '#b09d85']
    for (let row = 0; row < rows; row++)
      for (let col = -1; col < cols; col++) {
        const x = col * w + (chalk ? 0 : ((row % 2) * w) / 2),
          y = row * h
        const radius = wharf ? 1 : woodland ? 7 + 9 * r() : chalk ? 2 : 2 + 6 * r()
        c.fillStyle = palette[Math.floor(r() * 4)]
        c.beginPath()
        c.moveTo(x + 1, y + radius)
        c.lineTo(x + radius, y + 1)
        c.lineTo(x + w - 2 - radius, y + 1)
        c.lineTo(x + w - 1, y + radius)
        c.lineTo(x + w - 1, y + h - radius)
        c.lineTo(x + w - radius, y + h - 1)
        c.lineTo(x + radius, y + h - 1)
        c.lineTo(x + 1, y + h - radius)
        c.closePath()
        c.fill()
        c.strokeStyle = night ? '#5f8ca363' : '#ffeccc80'
        c.lineWidth = 1.3
        c.stroke()
        if (wharf) {
          if (night) {
            c.fillStyle = '#111d29c9'
            c.fillRect(x + 18, y + 5, w - 36, 2.5)
            for (let n = 0; n < 11; n++) c.fillRect(x + 19 + n * 4, y + h - 9, 1.75, 5)
          } else {
            c.strokeStyle = '#40261241'
            c.lineWidth = 0.7
            for (let k = 0; k < 11; k++) {
              const start = x + 2 + r() * 52,
                yy = y + 4 + r() * (h - 8)
              c.beginPath()
              c.moveTo(start, yy)
              c.bezierCurveTo(x + 65, yy + 3, x + 100, yy - 2, x + w - 3 - r() * 36, yy)
              c.stroke()
            }
          }
          for (const end of [x + 7, x + w - 7])
            for (const row of [y + 7, y + h - 7]) {
              c.fillStyle = '#18131c91'
              c.fillRect(end - 1.6, row - 1.6, 3.2, 3.2)
              c.fillStyle = '#e7dbbb89'
              c.fillRect(end - 1.2, row - 1.2, 1.7, 1.4)
            }
        } else if (chalk) {
          c.strokeStyle = night ? '#496680' : '#e3decb'
          c.lineWidth = 1
          c.strokeRect(x + 5, y + 5, w - 10, h - 10)
          for (const edge of [x + 10, x + w - 10])
            for (const edgeY of [y + 10, y + h - 10]) {
              c.fillStyle = night ? '#1c2a40' : '#aca58d'
              c.fillRect(edge - 2, edgeY - 2, 4, 4)
            }
        } else if (night) {
          c.fillStyle = '#0b1b29b8'
          c.fillRect(x + 13, y + 6, w - 26, 3)
          c.fillRect(x + 6, y + 13, 3, h - 26)
          if ((row + col) % 3 === 0) {
            for (let n = 0; n < 6; n++) c.fillRect(x + w - 35 + n * 3, y + h - 17, 1.4, 8)
            c.fillStyle = woodland ? '#7cd8c0' : '#db754b'
            c.fillRect(x + w - 17, y + h - 18, 4, 4)
          }
        } else if (!woodland && r() < 0.47) {
          c.strokeStyle = '#6247357b'
          c.lineWidth = 0.86
          c.beginPath()
          let u = x + 10 + r() * (w - 20)
          c.moveTo(u, y + 1)
          for (let j = 1; j < 8; j++) {
            u += r() * 16 - 8
            c.lineTo(u, y + (j * h) / 8)
          }
          c.stroke()
        }
      }
    for (let j = 0; j < 820; j++)
      brush(c, r() * 640, r() * 640, 4 + r() ** 3 * 34, r() > 0.5 ? '#f2e6d41f' : '#11192414')
    if (woodland && !night)
      for (let j = 0; j < 220; j++) {
        const x = Math.floor(r() * cols) * w + (r() - 0.5) * 22
        const y = r() * 640
        brush(c, x, y, 8 + r() * 26, '#566532ac')
        for (let k = 0; k < 32; k++) {
          c.fillStyle = k % 3 ? '#4d642d66' : '#b8b75394'
          c.fillRect(x + (r() - 0.5) * 39, y + (r() - 0.5) * 28, 1 + r() * 3, 1 + r() * 3)
        }
      }
    stipple(c, r, night ? 12 : 23)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

function surface(scene: T.Scene, night: boolean) {
  function floor(quarter: Quarter | 'old', pieces: number[][]) {
    const texture = quarter === 'old' ? paving(night) : districtPavers(quarter, night)
    const tileRepeat = quarter === 'old' ? 9 : 8
    const material = new T.MeshStandardMaterial({
      map: texture,
      roughness: night ? 0.52 : 0.86,
      metalness: night ? 0.12 : 0,
    })
    for (const [x, z, w, d] of pieces) {
      const ground = new T.PlaneGeometry(w, d)
      ground.rotateX(-PI * 0.5)
      ground.translate(x, -0.008, z)
      const v = ground.attributes.position,
        uv = ground.attributes.uv
      for (let i = 0; i < 4; i++) uv.setXY(i, v.getX(i) / tileRepeat, v.getZ(i) / tileRepeat)
      const m = new T.Mesh(ground, material)
      m.receiveShadow = true
      scene.add(m)
    }
  }
  floor('old', [
    [0, -10, 60, 40],
    [0, 22.5, 60, 15],
  ])
  const centre = oldTown + outskirts / 2
  floor('wood', [[0, -centre, span, outskirts]])
  for (const side of [-1, 1]) {
    floor(side < 0 ? 'wharf' : 'ruins', [
      [side * centre, -10, outskirts, 40],
      [side * centre, (15 + extent) / 2, outskirts, extent - 15],
    ])
  }
  floor('cloud', [[0, centre, 2 * oldTown, outskirts]])
}

// Readable routes survive the oblique view: the long pair of edge lines is
// broken at intersections, with individual accents tuned to each district.
function avenueMask(c: Ctx, night: boolean) {
  const r = seeded(481)
  const gold = night ? '#ecb756' : '#be9751',
    bronze = night ? '#34314e' : '#7c5638'
  const mist = night ? '#44fed4' : '#b0bd86',
    port = night ? '#ffae47' : '#ddbd74'
  const ruin = night ? '#ff6950' : '#b15a34',
    sky = night ? '#81daff' : '#8f978e'
  function path(
    x: number,
    z: number,
    length: number,
    width: number,
    vertical: boolean,
    tone: string,
    trail = false,
    breakAt?: number,
  ) {
    c.save()
    c.translate(x, z)
    if (vertical) c.rotate(PI * 0.5)
    c.fillStyle = night ? '#0c142880' : trail ? '#c2c2aa5f' : '#f5dcaa36'
    c.fillRect(-length / 2, -width / 2, length, width)
    if (trail && !night) {
      const rows = width > 2 ? 5 : 2
      for (let j = 0; j < rows; j++)
        for (let i = -length / 2 + 0.05; i < length / 2 - 0.2; ) {
          const step = min(1 + 0.86 * r(), length / 2 - i)
          const h = width / rows
          const dz = j === 0 || j === rows - 1 ? r() * 0.11 : 0
          c.fillStyle = ['#e9dfbd51', '#eeedd98f', '#d5dac081', '#e9dfa963'][Math.floor(r() * 4)]
          c.fillRect(i, j * h - width / 2 + 0.04 + dz, step - 0.064, h - 0.08 - dz)
          i += step
        }
    }
    for (const side of [-1, 1]) {
      const v = side * (width / 2 - 0.05)
      const cuts =
        breakAt === undefined
          ? [[-length / 2, length / 2]]
          : [
              [-length / 2, breakAt - 2.1],
              [breakAt + 2.1, length / 2],
            ]
      for (const [a, b] of cuts) {
        if (b < a) continue
        c.fillStyle = night ? '#081724cd' : trail ? '#4b493255' : '#553b286d'
        c.fillRect(a, v - 0.115, b - a, 0.23)
        c.fillStyle = tone + (night ? 'df' : 'c8')
        c.fillRect(a, v - 0.04, b - a, 0.08)
        for (let i = a; i < b - 0.2; i += 1.1) {
          c.fillStyle = night ? '#0a1d25' : '#5046318f'
          c.fillRect(i, v - 0.135, 0.082, 0.27)
          if (night && i + 0.58 < b) {
            c.fillStyle = tone
            c.fillRect(i + 0.22, v - 0.35 * side, 0.34, 0.115)
          }
        }
      }
    }
    c.restore()
  }
  c.save()
  c.beginPath()
  c.rect(-extent, -extent, span, extent + 10)
  c.rect(-extent, 15, span, extent - 15)
  c.clip()
  // The four colours are carried by the road edges right through to the lamps.
  const mid = oldTown + outskirts / 2
  for (let k = 0; k < 640; k++) {
    const x = r() * span - extent,
      z = -oldTown - r() * outskirts
    if (abs(x) < 3.7 || abs(z - northLamp) < 2.5) continue
    brush(c, x, z, 0.5 + r() * 4.6, night ? '#1635376c' : r() > 0.5 ? '#2d4c2798' : '#8a942783')
  }
  path(0, northLamp, span, 4.6, false, mist, true, 0)
  path(0, -mid, outskirts, 5.65, true, mist, true, northLamp + mid)
  for (let i = 0; i < 3100; i++) {
    const x = r() * span - extent,
      z = -oldTown - r() * outskirts
    if ((abs(z - northLamp) < 2.2 || abs(x) < 2.6) && r() < 0.92) continue
    c.fillStyle = night
      ? i % 2
        ? '#22ffbb49'
        : '#004d6e50'
      : ['#383e236c', '#b8b04fc2', '#c86c2166', '#566134aa'][i % 4]
    c.fillRect(x, z, 0.046 + 0.22 * r(), 0.036 + 0.06 * r())
  }

  // A single perimeter avenue, one spoke per gate and a clear central plaza.
  // Leave gaps in the kerbs so the entrances read as open crossings.
  for (const side of [-1, 1]) {
    const tone = side < 0 ? port : ruin
    path(side * portLamp, 0, span, 4.1, true, tone, false, 0)
    const start = 47
    path(
      (side * (start + extent)) / 2,
      0,
      extent - start,
      4.25,
      false,
      tone,
      false,
      side * (portLamp - (start + extent) / 2),
    )
    path(side * 19, (30 + ferryLamp) / 2, ferryLamp - 30, 3.95, true, sky)
    // Shallow side grain on the pier and old furnace loading aprons.
    for (const z of side < 0 ? [7.9, 17.1, 35.1, -26.4] : [8.2, 17.6, 34.3, -28.2]) {
      c.fillStyle = tone + '6d'
      c.fillRect(side * (extent - 15) - 14.85, z, 29.7, 0.15)
      for (let i = -14; i <= 14; i++) {
        c.fillStyle = night ? '#82989f62' : '#3d272541'
        c.fillRect(side * (extent - 15) + i, z - 0.065, 0.36, 0.28)
      }
    }
  }
  path(0, (44 + ferryLamp) / 2, ferryLamp - 44, 5, true, sky)
  path(0, ferryLamp, span, 4.9, false, sky, false, 0)

  // The street itself is the fighting floor. A broken octagonal border
  // frames the playable width. Only a faint seal sits behind the enemies.
  function plaza(x: number, z: number, rx: number, rz: number, tone: string) {
    c.save()
    c.translate(x, z)
    c.lineJoin = 'round'
    const outline = (inset: number, width: number, color: string) => {
      c.strokeStyle = color
      c.lineWidth = width
      for (const dx of [-1, 1])
        for (const dz of [-1, 1]) {
          const u = (rx - inset) * dx,
            v = (rz - inset) * dz
          c.beginPath()
          c.moveTo(u, 2.25 * dz)
          c.lineTo(u, v - 1.6 * dz)
          c.lineTo(u - 1.6 * dx, v)
          c.lineTo(2.65 * dx, v)
          c.stroke()
        }
    }
    brush(c, 0, 0, rx * 1.18, night ? '#1c374780' : '#fbe7c650')
    outline(0.22, 0.68, night ? '#071126bf' : '#553b2878')
    outline(0.045, 0.086, gold)
    outline(0.38, 0.122, tone)
    outline(0.69, 0.061, tone + 'bd')
    c.restore()
  }
  plaza(-39, 0, 8, 7.9, port)
  plaza(39, 0, 8, 7.9, ruin)
  plaza(0, -17, 5, 7.9, mist)
  function compass(x: number, z: number, extent: number, tone: string, points: number) {
    c.save()
    c.translate(x, z)
    const arc = (radius: number, size: number, color: string) => {
      c.beginPath()
      c.arc(0, 0, radius, 0, tau)
      c.lineWidth = size
      c.strokeStyle = color
      c.stroke()
    }
    arc(extent - 0.52, 1.16, night ? '#0d1a2abc' : '#44372c66')
    arc(extent, 0.094, gold)
    arc(extent - 0.18, 0.049, tone)
    arc(extent - 0.93, 0.11, tone)
    arc(extent - 0.81, 0.048, bronze)
    for (let i = 0; i < points; i++) {
      c.rotate(tau / points)
      c.fillStyle = i % 3 ? tone : gold
      c.beginPath()
      c.moveTo(0, extent - 0.22)
      c.lineTo(0.125, extent - 0.5)
      c.lineTo(0, extent - 0.76)
      c.lineTo(-0.125, extent - 0.5)
      c.closePath()
      c.fill()
      if (!(i % 3)) {
        c.fillStyle = tone
        c.fillRect(-0.29, extent + 0.16, 0.58, 0.13)
        c.fillRect(-0.15, extent + 0.36, 0.3, 0.095)
      }
    }
    c.restore()
  }
  compass(0, northLamp, 3.44, mist, 24)
  compass(-portLamp, 0, 3.38, port, 36)
  compass(portLamp, 0, 3.45, ruin, 24)
  compass(0, ferryLamp, 4.56, sky, 48)
  c.restore()
}
function stonework(scene: T.Scene, night: boolean) {
  const r = seeded(946)
  surface(scene, night)
  const tile = batch(scene, new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: 0.72 }), false, true)
  const inlay = batch(scene, new T.BoxGeometry(), new T.MeshBasicMaterial())
  // The pavilion shadows settle each site in the stone. Warm/cool washes
  // around shopfronts suggest reflected light without expensive point lights.
  const mask = canvas(2048, 2048, (c) => {
    const unit = c.canvas.width / span
    c.translate(1024, 1024)
    c.scale(unit, unit)
    c.fillStyle = night ? '#06131b66' : '#221b1f20'
    c.fillRect(-30, -30, 25.8, 60)
    c.fillRect(4.2, -30, 25.8, 60)
    c.clearRect(-30, -3.7, 60, 7.4)
    c.clearRect(-extent, 10, span, 5)
    avenueMask(c, night)
    c.save()
    c.globalCompositeOperation = 'destination-out'
    for (const s of sites.filter((s) => s.kind === 'bridge'))
      c.fillRect(s.x - s.w / 2, s.z - s.d / 2, s.w, s.d)
    c.restore()
    c.save()
    c.beginPath()
    c.rect(-extent, -extent, span, extent + 10)
    c.rect(-extent, 15, span, extent - 15)
    c.clip()
    for (const s of sites) {
      if (s.kind === 'bridge' || s.kind === 'rail' || s.kind === 'spring') continue
      c.fillStyle = night ? '#03081325' : '#2b160f17'
      for (let i = 0; i < 11; i++) {
        const b = i * i * 0.012
        c.fillRect(s.x - 0.5 * s.w - b, s.z - 0.5 * s.d - b, s.w + 2 * b, s.d + 2 * b)
      }
    }
    for (const x of [-39, 39]) {
      // Reflected ribbons from the electronic standards stop short of the centre.
      for (const side of [-1, 1]) {
        c.save()
        c.translate(x + 7.35 * side, -4.85)
        if (night) {
          const hue = side < 0 ? '#e32f7a' : '#00c6ff'
          brush(c, 0, 0, 5.6, hue + '69')
          for (let i = 0; i < 450; i++) {
            const y = r() * 7
            c.globalAlpha = 0.48 * r() * (1 - y / 7)
            c.fillStyle = hue
            c.fillRect((r() - 0.65) * 1.96, y, 0.1 + r() * 0.84, 0.08 + r() * 0.085)
          }
        } else {
          brush(c, 0, 0, 2, '#3a181746')
        }
        c.restore()
      }
    }
    for (const side of [-1, 1])
      for (const [offset, z, h] of plantings) {
        const x = side * offset
        if (!canPlant(x, z)) continue
        brush(c, x, z, h * 0.72, night ? '#07142998' : '#59452e9a')
        brush(c, x, z, h * 0.35, night ? '#131c308d' : z < -29 ? '#495b2797' : '#87513066')
      }
    for (const [x, z] of [
      [-5.9, -8.2],
      [5.7, -7.64],
      [-24.36, -1.78],
      [12.84, -10],
      [-5.85, 10],
      [6.86, 15],
      [-13.6, 15],
      [21.4, 10],
      [-25.4, 15.23],
      [27.2, 15.26],
      [-18.28, -18.9],
      [-27.76, -7.8],
      [27.1, -11],
      [-4.15, -26.21],
    ]) {
      brush(c, x, z, 2.6, night ? '#0410269b' : '#41180478')
      if (!night)
        for (let i = 0; i < 96; i++) {
          brush(c, x + 1.3 + 3.1 * (r() - 0.5), z + 3.1 * (r() - 0.5), 0.18 + 0.54 * r(), '#281e1744')
        }
    }
    c.restore()
  })
  const plane = (m: T.Material, y: number) => {
    const q = new T.Mesh(new T.PlaneGeometry(span, span), m)
    q.rotation.x = -PI * 0.5
    q.position.y = y
    scene.add(q)
    return q
  }
  plane(new T.MeshBasicMaterial({ map: mask, transparent: true, depthWrite: false }), -0.006).renderOrder = -3
  if (night) {
    const glints = canvas(1536, 1536, (c) => {
      const k = c.canvas.width / span
      c.translate(768, 768)
      c.scale(k, k)
      const neon = ['#ff7630', '#00ccff', '#dd315f', '#08e2dc', '#fd4c96']
      c.beginPath()
      c.rect(-extent, -extent, span, extent + 10)
      c.rect(-extent, 15, span, extent - 15)
      c.clip()
      for (const s of sites) {
        if (s.kind !== 'stall' && s.kind !== 'house' && s.kind !== 'tower') continue
        const tone = neon[s.id % neon.length]
        for (let side = 0; side < 2; side++) {
          c.save()
          c.translate(s.x, s.z)
          if (side) c.rotate(((s.x > 0 ? 1 : -1) * PI) / 2)
          else if (s.z < 0) c.rotate(PI)
          const d = side ? s.w : s.d
          c.translate(0, -d / 2)
          brush(c, 0, -0.25, 3.85, tone + '80')
          for (let i = 0; i < 165; i++) {
            const dx = (r() - 0.5) * 3
            const dz = -(0.3 + r() ** 2 * 3.65)
            c.fillStyle = tone
            c.globalAlpha = 0.45 * r() * max(0, 1 + dz / 4)
            c.fillRect(dx, dz, r() * 0.72 + 0.05, r() * 0.068 + 0.02)
          }
          c.restore()
        }
      }
      // Bake short reflections at the bridge posts and temple lamps.
      // The open centre of each encounter remains clear for attack tells.
      for (const side of [-1, 1]) {
        for (const s of sites) {
          if (s.kind !== 'bridge') continue
          const x = s.x + side * (s.w / 2 - 0.07)
          for (const end of [-1, 1]) brush(c, x, s.z + end * s.d * 0.5, 2.1, '#f02c778a')
        }
        for (const z of [26, 21.5, 17.35, 10.49])
          brush(c, side * (z < 11 ? 3 : 3.64), z - extent, 1.85, z < 11 ? '#ff4769a3' : '#42fbff8e')
        for (const z of approachLights) brush(c, side * 2.5, z, 1.8, '#74d5ff75')
      }
      for (let i = 0; i < 360; i++) {
        c.save()
        c.translate(r() * span - extent, r() * span - extent)
        c.scale(1, 0.15)
        brush(c, 0, 0, 0.4 + 1.8 * r(), '#5f98b333')
        c.restore()
      }
    })
    plane(
      new T.MeshBasicMaterial({
        map: glints,
        blending: T.AdditiveBlending,
        transparent: true,
        opacity: 0.76,
        depthWrite: false,
      }),
      -0.004,
    ).renderOrder = -2
  }
  // Paired stone channels with broken bronze inlays. Long street markings
  // remain readable in the foreshortened third-person view.
  const line = night ? '#58c7c5' : '#bf9957'
  for (const side of [1, -1]) {
    for (let i = 0; i < 50; i++) {
      const u = -29.4 + i * 1.2
      if (abs(u) < 4.5) continue
      const slab = night ? '#415363' : ['#8f8376', '#998673', '#857966'][i % 3]
      const size = i % 4 === 0 ? 0.15 : 0.84
      tile.at(slab, u, -0.034, side * 3.96, 1.177, 0.09, 0.36)
      inlay.at(line, u, 0.015, side * 3.96, size, 0.007, 0.036)
      if ((u > 9.3 && u < 15.7) || abs(u + 17) < 8.1) continue
      tile.at(slab, side * 3.96, -0.034, u, 0.36, 0.09, 1.177)
      inlay.at(line, side * 3.96, 0.015, u, 0.036, 0.007, size)
      if (night && i % 4 === 0) inlay.at('#ff8539', side * 3.42, 0.006, u, 0.1, 0.008, 0.79)
    }
  }
  for (let edge = 0; edge < 2; edge++) {
    const z = edge ? 15.23 : 9.77
    for (let i = 0; i < span; i++) {
      const x = -extent + 0.5 + i
      tile.at(night ? '#264054' : ['#ab9f8d', '#bcad99', '#988d79'][i % 3], x, -0.063, z, 0.987, 0.225, 0.52)
      tile.at(night ? '#345572' : '#c4b4a6', x, -0.02, z + (edge ? 0.335 : -0.335), 0.978, 0.092, 0.143)
      if (night) inlay.at(i % 4 === 0 ? '#fe686a' : '#65edea', x, 0.053, z, 0.85, 0.008, 0.055)
    }
  }
  // Flush guide lights mark the last run from the tunnel mouth to the ferry.
  for (const side of [-1, 1])
    for (const z of approachLights) {
      tile.at(night ? '#273653' : '#726457', side * 2.5, -0.029, z, 0.42, 0.09, 1.25)
      inlay.at(night ? '#8fe8fc' : '#e6be6c', side * 2.5, 0.021, z, 0.12, 0.009, 0.91)
    }
  // Keep the outer wall footings visible even from the high roofs.
  for (const side of [-1, 1]) {
    tile.at(night ? '#25334c' : '#77695c', side * (extent - 0.18), -0.12, 0, 0.35, 0.51, span)
    inlay.at(night ? '#33bec8' : '#d9ab5d', side * (extent - 0.22), 0.14, 0, 0.048, 0.012, span)
    tile.at(night ? '#25334c' : '#77695c', 0, -0.12, side * (extent - 0.18), span - 0.7, 0.51, 0.35)
    inlay.at(night ? '#33bec8' : '#d9ab5d', 0, 0.14, side * (extent - 0.22), span - 0.7, 0.012, 0.048)
  }
  tile.end()
  inlay.end()
}

// The city lights stretch across the low spots in the paving. A single
// shared print breaks their reflections into horizontal ribbons as if seen
// in puddles. Nothing is sampled from the framebuffer.
function wetAsphalt(scene: T.Scene) {
  const r = seeded(206)
  const wash = canvas(256, 512, (c) => {
    const pixel = c.createImageData(256, 512)
    for (let row = 0; row < 512; row++) {
      const v = row / 512
      const displacement = 0.039 * sin(row * 0.042) + 0.021 * sin(row * 0.24) + 0.082 * (r() - 0.5)
      const flare = pow(r(), 7)
      for (let col = 0; col < 256; col++) {
        const u = col / 128 - 1 + displacement * (0.4 + v) + 0.04 * (r() - 0.5)
        const streak = pow(0.5 + 0.5 * cos((u + 0.01 * sin(row)) * 29), 8)
        const light = 0.4 + 0.38 * cos(u * 11) + 0.35 * streak + flare * 0.56
        const wet =
          sin(v * 29 + u * 3) +
          sin(17 * u + v * 16) +
          sin(7 * u - 8 * v) +
          0.35 * sin(32 * u + 157 * v) +
          0.5 * sin(67 * v - u * 19)
        const fade = max(0, 1 - u * u) ** 2 * (1 - v) ** 0.83 * min(1, v * 24)
        const i = (256 * row + col) * 4
        pixel.data[i] = pixel.data[i + 1] = pixel.data[i + 2] = 255
        pixel.data[i + 3] = 165 * light * fade * (0.13 + 0.87 * T.MathUtils.smoothstep(wet, -0.6, 0.18))
      }
    }
    c.putImageData(pixel, 0, 0)
  })
  const shimmer = batch(
    scene,
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: wash,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.68,
    }),
  )
  // Set each colour from the building or lamp above the pavement.
  const colors = ['#41fff5', '#ff4883', '#7aefff', '#ff973f', '#649cff']
  for (const s of sites) {
    if (s.kind === 'house' || s.kind === 'tower') {
      const side = s.z < 0 ? 1 : -1
      const tone = colors[s.id % colors.length]
      for (const j of [-1, 0, 1]) {
        const depth = j ? 3.7 : 4.9
        const z = s.z + ((s.d + depth) * side) / 2
        if (z + depth / 2 > 10 && z - depth / 2 < 15) continue
        shimmer.at(
          tone,
          s.x + j * (s.w / 2 - 0.7),
          -0.001,
          z,
          j ? 1.7 : 3.5,
          depth,
          1,
          side < 0 ? PI : 0,
          -PI / 2,
        )
      }
    }
    if (s.kind === 'bridge') {
      for (const side of [-1, 1])
        for (const along of [-1, 1])
          shimmer.at(
            '#ff355e',
            s.x + side * (s.w * 0.5 - 0.07),
            -0.001,
            s.z + along * (s.d * 0.5 + 1.425),
            1.9,
            2.85,
            1,
            along < 0 ? PI : 0,
            -PI / 2,
          )
    }
  }
  for (const x of [-39, 39])
    for (const side of [-1, 1]) {
      shimmer.at(side < 0 ? '#ff316c' : '#32deff', x + 7.5 * side, -0.001, -1.37, 3.9, 7.0, 1, 0, -PI / 2)
      shimmer.at(side < 0 ? '#ff8638' : '#12c6e5', x + 6 * side, -0.001, 5.03, 4.65, 5.4, 1, 0, -PI / 2)
    }
  shimmer.end()
}

// Recycle a small field around the camera. Particles drift in world space
// and fade at the boundary before wrapping, even at sprinting speed.
function streetAir(scene: T.Scene, night: boolean, maple: T.Shape) {
  const r = seeded(237)
  const mesh = new T.InstancedMesh(
    night ? new T.PlaneGeometry(1, 1) : new T.ShapeGeometry(maple),
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: night ? 0.26 : 0.85,
      blending: night ? T.AdditiveBlending : T.NormalBlending,
      forceSinglePass: true,
    }),
    night ? 530 : 115,
  )
  const colors = night
    ? ['#bad9ff', '#83ceff', '#ff9aec']
    : ['#f9aa21', '#da4d12', '#f48027', '#ffc546', '#9b3117']
  const flecks = Array.from({ length: mesh.count }, (_, i) => {
    mesh.setColorAt(i, new T.Color(colors[i % colors.length]))
    return {
      x: 26 * r(),
      z: 26 * r(),
      phase: 10 * r(),
      speed: night ? 7.4 + r() * 4 : 0.58 + r() * 0.59,
      scale: 0.08 + r() * 0.105,
    }
  })
  const transform = new T.Object3D()
  const wrap = (d: number) => d - 26 * Math.round(d / 26)
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(mesh)
  return (time: number, reduced: boolean, player?: T.Vector3) => {
    mesh.visible = !reduced
    if (reduced || !player) return
    for (let i = 0; i < flecks.length; i++) {
      const { x, z, phase, speed, scale } = flecks[i]
      const y = 10 - ((time * speed + phase) % 10)
      const a = time * 1.57 + phase * 3
      const dx = wrap(x - player.x + (night ? -y * 0.149 : time * 1.06 + 0.58 * cos(a)))
      const dz = wrap(z - player.z + (night ? y * 0.03 : 0.71 * sin(a * 0.61)))
      const fade = min(1, (13 - max(abs(dx), abs(dz))) * 0.43, y * 3, (10 - y) * 2)
      if (night) {
        transform.rotation.set(0.03, i % 2 ? PI / 2 : 0, 0.15)
        transform.scale.set(0.012 * fade, scale * 1.96 * fade, 1)
      } else {
        transform.rotation.set(a * 2 + cos(a), phase * 2 + sin(a), a * 0.62)
        transform.scale.set(scale * fade, scale * 0.77 * fade, 1)
      }
      transform.position.set(dx + player.x, y, dz + player.z)
      transform.updateMatrix()
      mesh.setMatrixAt(i, transform.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}

export function setting(scene: T.Scene, night: boolean) {
  const skyline = panorama(scene, night)
  if (night) wetAsphalt(scene)
  stonework(scene, night)
  bridgeDecks(scene, night)
  courtsInlay(scene, night)
  const silk = standards(scene, night)
  const groveData = grove(scene, night)
  const water = ripples(night, false),
    flicker = ripples(night, true)
  const stream = new T.Mesh(
    new T.PlaneGeometry(span, 5),
    new T.MeshStandardMaterial({
      map: water,
      roughness: 0.34,
      metalness: 0.12,
    }),
  )
  stream.rotation.x = -PI / 2
  stream.receiveShadow = true
  stream.position.set(0, -0.055, 12.5)
  const caustics = new T.Mesh(
    stream.geometry,
    new T.MeshBasicMaterial({
      map: flicker,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: night ? 0.65 : 0.51,
    }),
  )
  caustics.rotation.x = -PI / 2
  caustics.position.set(0, -0.048, 12.5)
  scene.add(stream, caustics)
  const air = streetAir(scene, night, groveData.maple)
  return (time: number, reduced: boolean, player?: T.Vector3) => {
    const t = reduced ? 0 : time
    if (player) groveData.target.value.copy(player).y += 1.0
    skyline(t)
    silk(t, player)
    water.offset.x = 0.5 + t * 0.012
    flicker.offset.x = 0.5 - t * 0.016
    caustics.material.opacity = (night ? 0.66 : 0.5) + 0.085 * sin(t * 2)
    air(t, reduced, player)
  }
}
