import * as T from 'three/webgpu'
import {
  attribute,
  cameraViewMatrix,
  mix,
  positionLocal,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { enamel, jewel, plate, spun, type Finish } from './creatures.ts'
import type { Block } from './run-course.ts'

// Both eras share the same landing footprint. The structural members are
// baked together by obstacle, so a hit can hide one prop in a single step.
type Parts = T.BufferGeometry[]
type Point = [number, number, number]
const { PI, sin, cos, min, max } = Math
const sides = [-1, 1]
const ink: Finish = [0x301b19, 0x08131f]
const iron: Finish = [0x503433, 0x202937]
const oak: Finish = [0x7c3c20, 0x354764]
const cedar: Finish = [0xad6031, 0x4e657a]
const slat: Finish = [0xc48548, 0x657f95]
const bronze: Finish = [0xb67b36, 0x74849d]
const gold: Finish = [0xf5b851, 0xc4d5e9]
const enamelRed: Finish = [0xa21b0e, 0xae143d]
const red: Finish = [0xcf3515, 0xef1d50, 0.19]
const silk: Finish = [0x942b1d, 0x24305c]
const jade: Finish = [0x117364, 0x12608a]
const tile: Finish = [0x24313c, 0x15203b]
const lip: Finish = [0x555d62, 0x405c72]
const edge: Finish = [0xffcc78, 0x3aefff, 0.9]
const coral: Finish = [0xf55a16, 0xff1752, 1.12]
const white: Finish = [0xffebb6, 0x9efbff, 1.35]
const green: Finish = [0x38ffc1, 0x28ffe1, 1.6]

function box(f: Finish, w: number, h: number, d: number, ...center: Point) {
  return enamel(new T.BoxGeometry(w, h, d).translate(...center), f)
}
function line(f: Finish, radius: number, ...points: Point[]) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  return enamel(new T.TubeGeometry(curve, points.length - 1, radius, 6), f)
}
function brace(p: Parts, f: Finish, x: number, y: number, z: number, dx: number, dy: number, r: number) {
  p.push(box(f, Math.hypot(dx, dy), r, r, 0, 0, 0).rotateZ(Math.atan2(dy, dx)).translate(x, y, z))
}
function post(p: Parts, x: number, z: number, h: number, r: number) {
  p.push(box(ink, r * 1.58, 0.15, r * 1.58, x, 0.075, z), box(oak, r, h, r, x, h / 2, z))
  for (const y of [0.16, h - 0.09]) p.push(box(bronze, r * 1.23, 0.06, r * 1.23, x, y, z))
}

// Thin, hand-painted angular motifs read at the gameplay camera's scale.
function chevron(p: Parts, x: number, y: number, z: number, r: number, fill: Finish) {
  p.push(
    plate(fill, 0.012, [-1, -0.23], [0, 0.41], [1, -0.23], [1, -0.61], [0, -0.08], [-1, -0.61])
      .scale(r, r, 1)
      .rotateX(-PI / 2)
      .translate(x, y, z),
  )
}
function crate(p: Parts, { w, h, d }: Block) {
  const a = w / 2,
    b = d / 2
  p.push(box(ink, w - 0.04, h - 0.04, d - 0.052, 0, h / 2, 0))
  const n = max(3, Math.round(d / 0.19))
  for (let i = 0; i < n; i++) {
    p.push(box(i % 3 ? cedar : slat, w - 0.06, 0.055, d / n - 0.013, 0, h - 0.044, ((i + 0.5) * d) / n - b))
  }
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const y = (h * (i + 0.5)) / 4
      const wood = i % 2 ? cedar : oak
      p.push(box(wood, w - 0.05, h / 4 - 0.011, 0.042, 0, y, s * (b - 0.024)))
      p.push(box(wood, 0.042, h / 4 - 0.011, d - 0.05, s * (a - 0.024), y, 0))
    }
    for (const y of [0.06, h - 0.06]) p.push(box(oak, w, 0.115, 0.063, 0, y, s * b))
    const rail = min(a * 0.45, 0.138)
    const x = (a - rail) * s
    p.push(
      box(iron, 0.107, h + 0.006, d + 0.035, x, h / 2, 0),
      box(bronze, 0.036, h + 0.016, d + 0.05, x, h / 2, 0),
    )
    for (const t of sides) {
      p.push(box(bronze, 0.167, 0.122, 0.099, x, h - 0.053, b * t))
      p.push(box(edge, 0.12, 0.018, 0.069, x, h + 0.014, (b - 0.097) * t))
      p.push(jewel(gold, x, h - 0.059, t * (b + 0.056), 0.026, 0.026, 0.012))
    }
  }
  const size = min(0.4, w * 0.38, d * 0.46)
  p.push(
    box(enamelRed, size, 0.012, size, 0, 0, 0)
      .rotateY(PI / 4)
      .translate(0, h - 0.005, 0),
  )
  for (const s of sides)
    p.push(
      box(white, size * 0.844, 0.018, 0.043, 0, 0, 0)
        .rotateY(PI * 0.25 * s)
        .translate(0, h + 0.01, 0),
    )
  if (w > 1.1) {
    const half = (w - 0.38) / 2
    for (const s of sides) brace(p, slat, half * 0.49 * s, h / 2, b + 0.012, half * 0.98, (h - 0.17) * s, 0.069)
  }
}

// Red seal and paired diagonal cuts consistently identify fragile vessels.
function barrel(p: Parts, { w, h, d }: Block) {
  const r = min(w, d) * 0.5
  p.push(spun(oak, [0.84 * r, 0], [r, h * 0.33], [r, h * 0.64], [r * 0.84, h], [0, h]))
  for (let i = 0; i < 12; i++) {
    const u = ((i + 0.5) * PI) / 6
    p.push(
      line(
        iron,
        0.012,
        ...[0.05, 0.29, 0.66, 0.95].map((t, j): Point => {
          const radius = (j === 0 || j === 3 ? 0.845 : 0.972) * r
          return [cos(u) * radius, h * t, sin(u) * radius]
        }),
      ),
    )
  }
  for (const y of [0.09, 0.8]) {
    p.push(spun(iron, [r * 0.94, h * y], [r * 0.97, h * (y + 0.105)]))
    p.push(spun(bronze, [r * 0.974, h * (y + 0.03)], [r * 0.988, h * (y + 0.06)]))
  }
  p.push(spun(enamelRed, [r * 0.84, h + 0.004], [0, h + 0.004]))
  p.push(spun(coral, [r * 0.88, h - 0.035], [r * 0.88, h + 0.017], [r * 0.78, h + 0.017]))
  for (const s of sides) {
    p.push(
      box(white, r * 1.18, 0.018, 0.056, 0, 0, 0)
        .rotateY(s * 0.785)
        .translate(0, h + 0.015, 0),
    )
  }
  p.push(
    box(enamelRed, 0.3, 0.32, 0.035, 0, 0, 0)
      .rotateZ(0.785)
      .translate(0, h * 0.48, r * 0.969),
  )
  for (const s of sides) brace(p, white, 0, h * 0.48, r * 1.024, 0.163, 0.166 * s, 0.037)
}

function rail(p: Parts, { w, d, h }: Block) {
  const n = max(2, Math.round(w / 1.6))
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * (w - 0.26)
    post(p, x, 0, h - 0.12, 0.143)
    for (const s of sides) brace(p, bronze, x + s * 0.128, h - 0.327, 0, 0.267, 0.264 * s, 0.073)
  }
  p.push(box(iron, w, 0.12, d * 0.76, 0, h - 0.12, 0))
  p.push(box(enamelRed, w, 0.093, d, 0, h - 0.046, 0))
  const count = Math.max(3, Math.round(w / 0.286))
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) * w) / count - w / 2
    p.push(box(i % 3 ? cedar : slat, w / count - 0.017, 0.028, d * 0.82, x, h - 0.002, 0))
    for (const s of sides) p.push(jewel(iron, x, h + 0.013, s * (d * 0.31), 0.022, 0.009, 0.022))
  }
  for (const s of sides) p.push(box(edge, w, 0.019, 0.027, 0, h + 0.008, s * d * 0.435))
  for (const s of sides) {
    p.push(box(edge, w, 0.028, 0.026, 0, h - 0.048, (s * d) / 2))
    p.push(box(bronze, 0.155, 0.146, d + 0.046, s * (w / 2 - 0.085), h - 0.062, 0))
  }
}

// The spring takes the form of a war drum set into the street. Brass studs
// and an emissive double lift mark stay visible from either direction.
function spring(p: Parts, { w, d, h }: Block) {
  const r = min(w, d) * 0.5
  p.push(spun(ink, [r * 0.82, 0], [r, h * 0.28], [r * 0.91, h * 0.86], [r * 0.81, h]))
  p.push(spun(green, [r * 0.991, h * 0.32], [r * 0.982, h * 0.48]))
  p.push(spun(bronze, [r * 0.94, h * 0.72], [r * 0.958, h * 0.95], [r * 0.86, h]))
  p.push(spun(jade, [r * 0.86, h], [0, h]))
  p.push(spun(green, [r * 0.786, h + 0.005], [r * 0.71, h + 0.005]))
  for (let i = 0; i < 18; i++) {
    const angle = (i * PI) / 9
    p.push(jewel(i % 3 ? gold : white, cos(angle) * r * 0.878, h, sin(angle) * r * 0.878, 0.027, 0.032, 0.027))
  }
  for (const s of sides) chevron(p, 0, h + 0.014, s * r * 0.171, r * 0.464, green)
}

function lantern(p: Parts, x: number, y: number, z: number) {
  const pieces = [
    spun(iron, [0.014, 0], [0.014, -0.08]),
    spun(bronze, [0.04, -0.07], [0.096, -0.095], [0.082, -0.148]),
    spun(coral, [0.075, -0.125], [0.134, -0.193], [0.144, -0.29], [0.121, -0.372], [0.08, -0.412]),
    spun(edge, [0.141, -0.222], [0.149, -0.264], [0.144, -0.302]),
    spun(iron, [0.083, -0.396], [0.083, -0.435], [0.04, -0.45]),
    jewel(gold, 0, -0.465, 0, 0.038, 0.047, 0.038),
    spun(red, [0.018, -0.498], [0.04, -0.673]),
  ]
  for (const side of sides)
    pieces.push(
      line(
        enamelRed,
        0.008,
        [0, -0.12, 0.051],
        [0, -0.215, 0.132],
        [0, -0.304, 0.133],
        [0, -0.411, 0.072],
      ).rotateY(side * 0.55),
    )
  for (const part of pieces) p.push(part.translate(x, y, z))
}

// The stalls are open sided. Golden and red produce, slats and brass
// joinery give the eye a consistent scale under the soft fabric canopy.
function awning(p: Parts, { w, d, h, id }: Block) {
  const a = w / 2,
    b = d / 2
  for (const s of sides) for (const t of sides) post(p, s * (a - 0.157), t * (b - 0.155), h - 0.084, 0.103)
  p.push(box(ink, w - 0.32, 0.43, d - 0.31, 0, 0.276, 0))
  p.push(box(cedar, w - 0.19, 0.065, d - 0.175, 0, 0.49, 0))
  const count = max(3, Math.round(w / 0.53)),
    width = (w - 0.36) / count
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) * width - a + 0.18
    p.push(box(i % 2 ? oak : cedar, width - 0.015, 0.386, 0.04, x, 0.27, b - 0.135))
    for (let j = 0; j < 3; j++) {
      const shade: Finish = [
        [0xe68a17, 0x73b2ef],
        [0x9a3410, 0xd24e90],
        [0x738a36, 0x2ad3c7],
      ][(i + id) % 3] as Finish
      p.push(jewel(shade, x + (j - 1) * 0.12, 0.564 + (j % 2) * 0.075, b - 0.24, 0.105, 0.12, 0.105))
    }
  }
  for (const s of sides) {
    p.push(box(oak, w, 0.08, 0.09, 0, h - 0.136, s * (b - 0.108)))
    p.push(box(bronze, 0.079, 0.115, d + 0.045, s * (a - 0.062), h - 0.061, 0))
    lantern(p, s * (a - 0.145), h - 0.084, b + 0.011)
  }
  const fabric = id % 2 ? jade : silk
  const n = max(4, Math.round(w / 0.425))
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) * w) / n - a
    const sw = w / n
    const shade: Finish = i % 3 === 1 ? (id % 2 ? [0x338672, 0x1f7c9c] : [0xc85527, 0x4a3875]) : fabric
    const cloth = new T.BoxGeometry(sw, 0.05, d, 6, 1, 4)
    const attr = cloth.attributes.position
    for (let j = 0; j < attr.count; j++) {
      const u = attr.getX(j) / sw,
        v = attr.getZ(j) / d
      attr.setY(j, attr.getY(j) - 0.042 * u * u - 0.12 * v - 0.032 * v * v)
    }
    cloth.computeVertexNormals()
    p.push(enamel(cloth.translate(x, h - 0.04, 0), shade))
    p.push(
      plate(
        shade,
        0.03,
        [-sw / 2, 0.004],
        [sw / 2, 0.004],
        [sw / 2, -0.092],
        [sw * 0.24, -0.138],
        [0, -0.158],
        [-sw * 0.24, -0.138],
        [-sw / 2, -0.092],
      ).translate(x, h - 0.093, b),
    )
    p.push(box(i % 3 === 1 ? edge : bronze, sw - 0.009, 0.022, 0.028, x, h - 0.175, b + 0.009))
  }
  for (const s of sides) {
    p.push(box(edge, w, 0.015, 0.041, 0, h - 0.014 - s * 0.052, s * (b - 0.062)))
    p.push(
      box(gold, 0.032, 0.02, d - 0.075, 0, 0, 0)
        .rotateX(0.12 / d)
        .translate(s * (a - 0.12), h - 0.009, 0),
    )
  }
}

// A broad, nearly level field of tiles with raised corners. The ridge rises
// only a few centimetres above the collision plane so feet still read planted.
function roof(p: Parts, { w, d, h }: Block) {
  const a = w / 2,
    b = d / 2
  const xPillar = a - 0.34,
    zPillar = b - 0.24
  for (const s of sides) {
    p.push(box(ink, w - 0.33, 0.137, 0.19, 0, h - 0.3, zPillar * s))
    p.push(box(silk, w - 0.47, 0.16, 0.124, 0, h - 0.415, zPillar * s))
    p.push(box(oak, 0.172, 0.133, d - 0.146, s * xPillar, h - 0.27, 0))
    for (const t of sides) {
      const x = t * xPillar,
        z = s * zPillar
      post(p, x, z, h - 0.186, 0.169)
      p.push(box(bronze, 0.359, 0.106, 0.327, x, h - 0.595, z))
      p.push(box(silk, 0.471, 0.107, 0.452, x, h - 0.511, z))
      p.push(box(gold, 0.538, 0.039, 0.48, x, h - 0.444, z))
      brace(p, oak, x - t * 0.282, h - 0.699, z, -t * 0.544, 0.487, 0.107)
    }
    lantern(p, s * (xPillar - 0.495), h - 0.413, zPillar + 0.054)
  }
  // Tile lips overlap down both slopes. The repeating ridges stay visible
  // in the distance while the first row breaks up the silhouette.
  const point = (u: number, v: number, offset = 0): Point => [
    a * u,
    h - 0.044 - 0.13 * Math.abs(v) ** 1.42 + u ** 8 * (0.083 + 0.165 * v * v) + offset,
    b * v,
  ]
  const n = max(7, Math.round(w / 0.204))
  const course = max(3, Math.round(b / 0.31))
  const shades: Finish[] = [tile, [0x2f3846, 0x1a2c45], [0x39404d, 0x213453]]
  for (const s of sides) {
    const beam = Array.from({ length: n + 1 }, (_, j) => point((2 * j) / n - 1, s, -0.054))
    p.push(line(oak, 0.079, ...beam))
    for (let i = 0; i <= n; i++) {
      const u = (2 * i) / n - 1,
        next = u + 2 / n
      const boundary = i === 0 || i === n
      const path = Array.from({ length: course + 1 }, (_, k) => point(u, (k * s) / course, 0.003))
      p.push(line(boundary ? bronze : lip, boundary ? 0.064 : 0.033, ...path))
      const [x, y, z] = point(u, s, 0)
      p.push(enamel(new T.CylinderGeometry(0.056, 0.051, 0.064, 9).rotateX(PI / 2).translate(x, y, z), lip))
      p.push(jewel(i % 4 === 0 ? edge : bronze, x, y, z + 0.035 * s, 0.033, 0.033, 0.017))
      if (boundary) {
        const v = Math.sign(u)
        p.push(line(bronze, 0.066, [x - v * 0.28, y - 0.154, z], [x, y, z], [x + v * 0.082, y + 0.096, z]))
        p.push(jewel(gold, x + v * 0.091, y + 0.163, z, 0.056, 0.139, 0.058))
      }
      if (i === n) continue
      const plates = [[], [], []] as number[][]
      for (let j = 0; j < course; j++) {
        const v = (j * s) / course,
          far = ((j + 1) * s) / course
        const p1 = point(u, v, -0.012),
          p2 = point(u, far, 0.002),
          p3 = point(next, v, -0.012),
          p4 = point(next, far, 0.002)
        const strip = plates[(i * 13 + j * 7 + Math.floor(23 * Math.abs(u))) % 3]
        if (s > 0) strip.push(...p1, ...p2, ...p3, ...p3, ...p2, ...p4)
        else strip.push(...p1, ...p3, ...p2, ...p3, ...p4, ...p2)
        // Cap the lifted edge of the clay tile.
        const p5 = point(u, far, -0.031),
          p6 = point(next, far, -0.031)
        plates[0].push(...p2, ...p5, ...p4, ...p5, ...p6, ...p4)
      }
      plates.forEach((strip, i) => {
        if (!strip.length) return
        const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(strip, 3))
        g.computeVertexNormals()
        p.push(enamel(g, shades[i]))
      })
    }
  }
  p.push(line(lip, 0.063, ...Array.from({ length: n + 1 }, (_, i) => point((2 * i) / n - 1, 0, 0.009))))
  for (const s of sides) {
    p.push(line(bronze, 0.063, point(0.82 * s, 0, 0.078), point(s, 0, 0.099), [s * (a + 0.1), h + 0.253, 0]))
    p.push(jewel(gold, s * (a + 0.127), h + 0.283, 0, 0.067, 0.116, 0.065))
    p.push(line(edge, 0.018, ...Array.from({ length: n + 1 }, (_, j) => point((2 * j) / n - 1, s * 0.93, 0.039))))
  }
}

// In the other city the tiled ridges become louvers and copper fittings
// become recessed strip lights. The cap is still flush with the same ledge.
function catwalk(p: Parts, { w, h, d }: Block) {
  const a = w / 2,
    b = d / 2
  for (const s of sides) {
    for (const t of sides) {
      const x = s * (a - 0.216),
        z = t * (b - 0.212)
      post(p, x, z, h - 0.22, 0.161)
      p.push(box(iron, 0.246, 0.19, 0.255, x, h - 0.376, z))
      brace(p, lip, x - 0.24 * s, h - 0.511, z, -0.43 * s, 0.43, 0.104)
      p.push(box(coral, 0.053, h * 0.39, 0.033, x, h * 0.47, z + 0.082))
    }
    p.push(box(oak, w - 0.126, 0.141, 0.116, 0, h - 0.294, s * (b - 0.215)))
    p.push(box(ink, 0.185, 0.242, d - 0.03, s * (a - 0.1), h - 0.116, 0))
    p.push(box(edge, 0.039, 0.047, d - 0.095, s * a, h - 0.074, 0))
    p.push(box(lip, 0.089, 0.11, d - 0.03, s * (a - 0.117), h - 0.047, 0))
  }
  p.push(box(tile, w - 0.09, 0.184, d - 0.025, 0, h - 0.102, 0))
  const n = max(2, Math.round((w - 0.405) / 0.99)),
    side = (w - 0.395) / n
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5 - n / 2) * side
    p.push(box(i % 2 ? oak : lip, side - 0.025, 0.058, d - 0.277, x, h - 0.026, 0))
    p.push(box(tile, side * 0.61, 0.015, d * 0.31, x, h + 0.002, 0))
    for (let j = -2; j <= 2; j++) p.push(box(iron, side * 0.59, 0.027, d * 0.022, x, h + 0.012, j * d * 0.054))
    for (const s of sides) {
      p.push(box(ink, 0.136, 0.198, 0.133, x + side * 0.5, h - 0.092, s * (b - 0.059)))
      p.push(box(i % 3 === 0 ? coral : edge, side * 0.767, 0.039, 0.036, x, h - 0.089, s * b))
      p.push(box(edge, side * 0.5, 0.022, 0.03, x, h + 0.007, s * (b - 0.194)))
      for (const t of sides) {
        p.push(
          box(bronze, 0.126, 0.026, 0.038, 0, 0, 0)
            .rotateY(s * t * 0.779)
            .translate(x + t * (side / 2 - 0.098), h + 0.009, s * (b - 0.297)),
        )
      }
    }
  }
}

// A geometric echo indicates a perch that can be restored with Tab. The
// dashed contour is a single mesh even with the vertical corner markers.
function echo({ w, h, d }: Block) {
  const a = w / 2,
    b = d / 2,
    parts: Parts = []
  for (const s of sides) {
    const n = Math.ceil(w / 0.202),
      m = Math.ceil(d / 0.202)
    for (let i = 0; i < n; i++)
      parts.push(new T.BoxGeometry((0.56 * w) / n, 0.021, 0.031).translate(((i + 0.5) * w) / n - a, h, s * b))
    for (let i = 0; i < m; i++)
      parts.push(new T.BoxGeometry(0.031, 0.021, (0.56 * d) / m).translate(s * a, h, ((i + 0.5) * d) / m - b))
    for (const t of sides) {
      for (let j = 0.04; j < h; j += 0.26)
        parts.push(new T.BoxGeometry(0.026, 0.074, 0.026).translate(s * a, j, t * b))
    }
  }
  return mergeGeometries(parts)
}

// Small periodic grain sampled in world units rather than stretched across
// the entire obstacle. The palette has broader wood streaks by day and fine
// brushed cladding at night, with no image fetches.
function grain() {
  const size = 128
  const pixels = new Uint8Array(size * size * 4)
  let seed = 831
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  const grain = Array.from({ length: size }, random)
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++) {
      const index = (z * size + x) * 4
      const row = (z + Math.round(1.6 * sin((x * PI) / 32 + sin((z * PI) / 16)))) & (size - 1)
      pixels[index] = Math.floor(92 + random() * 72 + grain[row] * 88)
      pixels[index + 1] = Math.floor(119 + random() * 107)
      pixels[index + 2] = 232
      pixels[index + 3] = 255
    }
  const tex = new T.DataTexture(pixels, size, size)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipMapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

function makeGeometry(block: Block, night: boolean) {
  const p: Parts = []
  if (night && (block.kind === 'awning' || block.kind === 'roof')) catwalk(p, block)
  else ({ awning, barrel, crate, rail, roof, spring })[block.kind](p, block)
  return mergeGeometries(p)
}

export function courseProps(scene: T.Scene, blocks: readonly Block[]) {
  const night = uniform(0),
    pulse = uniform(1)
  const hero = uniform(new T.Vector3(-100, -100, 0))
  const body = new T.MeshStandardNodeMaterial({
    side: T.DoubleSide,
    metalness: 0.13,
    roughness: 0.61,
    alphaHash: true,
  })
  const tint = mix(attribute('dayTint', 'vec3'), attribute('nightTint', 'vec3'), night)
  const grainMap = grain()
  const pattern = texture(
    grainMap,
    positionLocal.xz.add(vec2(0.38, 0.96).mul(positionLocal.y)).mul(vec2(0.63, 1.11)),
  )
  const variation = mix(pattern.r, pattern.g, night).mul(0.56).add(0.61)
  const ao = smoothstep(0, 0.63, positionLocal.y).mul(0.44).add(0.56)
  body.colorNode = tint.mul(ao).mul(variation)
  body.emissiveNode = tint.mul(attribute('lamp', 'float')).mul(pulse)

  // Cut a feathered, stippled window only through parts above the
  // player's feet. Project onto the camera's right/up axes to keep the
  // rest of the landing area legible while travelling below the eaves.
  const offset = positionWorld.sub(hero)
  const relative = cameraViewMatrix.mul(vec4(offset.sub(vec3(0, 0.86, 0)), 0))
  const radius = vec2(relative.x, relative.y.mul(0.72)).length()
  const inFront = smoothstep(-0.54, -0.03, relative.z)
  const above = smoothstep(0.08, 0.34, offset.y)
  const occlusion = smoothstep(0.42, 0.87, radius).oneMinus().mul(above).mul(inFront)
  body.opacityNode = occlusion.oneMinus()

  const mark = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x211018 })
  const delta = uv().sub(0.5).abs()
  mark.opacityNode = smoothstep(0.2, 0.5, delta.x)
    .oneMinus()
    .mul(smoothstep(0.2, 0.5, delta.y).oneMinus())
    .mul(0.53)
  const outline = [0xffcc67, 0x50f6ff].map(
    (color) =>
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        depthWrite: false,
        opacity: 0.64,
      }),
  )
  const base = new T.PlaneGeometry(1, 1).rotateX(-PI / 2)
  const library = new Map<string, T.BufferGeometry>()
  function model(b: Block, night: boolean) {
    const key = [b.kind, b.w, b.h, b.d, night, b.kind === 'awning' ? b.id : 0].join('-')
    let g = library.get(key)
    if (!g) {
      g = makeGeometry(b, night)
      library.set(key, g)
    }
    return g
  }
  const items = blocks.map((block) => {
    const day = model(block, false)
    const city = block.kind === 'roof' || block.kind === 'awning' ? model(block, true) : day
    const prop = new T.Mesh(day, body)
    prop.name = 'Street ' + block.kind + ' ' + block.id
    prop.position.set(block.x, 0, block.z)
    prop.castShadow = prop.receiveShadow = true
    scene.add(prop)
    const shade = new T.Mesh(base, mark)
    shade.position.set(block.x + 0.055, 0.009, block.z + 0.074)
    shade.scale.set(block.w * 1.23 + 0.39, 1, block.d * 1.28 + 0.29)
    scene.add(shade)
    const hint = block.realm === -1 ? null : new T.Mesh(echo(block), outline[block.realm])
    if (hint) {
      hint.position.copy(prop.position)
      scene.add(hint)
    }
    return { block, shade, prop, day, city, hint }
  })
  // The scene owns the mounted meshes. Release the map and the inactive
  // era's geometry too when the renderer tears the shared material down.
  function freeHidden() {
    body.removeEventListener('dispose', freeHidden)
    grainMap.dispose()
    const visible = new Set(items.map(({ prop }) => prop.geometry))
    for (const geometry of library.values()) if (!visible.has(geometry)) geometry.dispose()
    library.clear()
  }
  body.addEventListener('dispose', freeHidden)
  return (time: number, mix: number, reduced: boolean, player?: T.Vector3, future = mix >= 0.5) => {
    night.value = mix
    pulse.value = (0.61 + mix * 0.61) * (reduced ? 1 : 1 + 0.057 * sin(time * 4.15))
    if (player) hero.value.copy(player)
    else hero.value.set(-100, -100, 0)
    for (const { block, prop, shade, day, city, hint } of items) {
      const active = block.realm === -1 || block.realm === Number(future)
      prop.visible = shade.visible = !block.broken && active
      if (hint) hint.visible = !active && !block.broken
      prop.geometry = future ? city : day
    }
  }
}
