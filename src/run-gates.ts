import * as T from 'three/webgpu'
import { attribute, mix, positionLocal, smoothstep, uniform, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { enamel, jewel, spun, type Finish } from './creatures.ts'

type Parts = T.BufferGeometry[]
type Point = [number, number, number]
const { PI, sin, cos } = Math
const ink: Finish = [0x2b1715, 0x0d1421]
const stone: Finish = [0x77645a, 0x303c59]
const sandstone: Finish = [0xac9080, 0x56617b]
const pine: Finish = [0x6d321c, 0x25304e]
const cedar: Finish = [0x9e5329, 0x415476]
const wheat: Finish = [0xd69d55, 0x7896b1]
const brass: Finish = [0xbb7134, 0x5f819e]
const gold: Finish = [0xf5b662, 0xafc2d3]
const red: Finish = [0xab2c13, 0xba1e4e]
const teal: Finish = [0x114e4a, 0x192858]
const tile: Finish = [0x333941, 0x151c3f]
const silk: Finish = [0xff6e1a, 0xfd1d61, 1.14]
const wick: Finish = [0xffb03a, 0x38eaff, 1.58]
const edge: Finish = [0xf5b768, 0x39f6ff, 0.7]

function block(f: Finish, w: number, h: number, d: number, ...at: Point) {
  return enamel(new T.BoxGeometry(w, h, d).translate(...at), f)
}
function tube(f: Finish, r: number, path: Point[]) {
  return enamel(
    new T.TubeGeometry(new T.CatmullRomCurve3(path.map((v) => new T.Vector3(...v))), path.length - 1, r, 5),
    f,
  )
}
function hoop(f: Finish, r: number, thickness: number, ...at: Point) {
  return enamel(new T.TorusGeometry(r, thickness, 5, 18).rotateX(-PI / 2).translate(...at), f)
}

// Low basalt base, lacquered timber shaft, bronze banding and four
// inset diamonds. The east rail stays below the characters' waists.
function mooring(p: Parts, z: number, lit: boolean, east: boolean) {
  p.push(block(stone, 0.38, 0.167, 0.38, 0, 0.115, z), block(sandstone, 0.338, 0.053, 0.338, 0, 0.224, z))
  p.push(block(ink, 0.25, 0.427, 0.25, 0, 0.457, z), block(red, 0.229, 0.393, 0.26, 0, 0.457, z))
  p.push(block(brass, 0.303, 0.083, 0.299, 0, 0.281, z), block(brass, 0.305, 0.058, 0.305, 0, 0.572, z))
  p.push(block(cedar, 0.33, 0.062, 0.33, 0, 0.633, z), block(ink, 0.354, 0.036, 0.354, 0, 0.681, z))
  for (const s of [-1, 1]) {
    p.push(
      block(gold, 0.115, 0.115, 0.025, 0, 0, 0)
        .rotateZ(PI / 4)
        .rotateY(PI / 2)
        .translate(s * 0.132, 0.449, z),
    )
    p.push(jewel(red, s * 0.156, 0.449, z, 0.025, 0.046, 0.041))
  }
  if (!lit) {
    p.push(spun(brass, [0.131, 0.698], [0.136, 0.756], [0.067, 0.808], [0, 0.821]).translate(0, 0, z))
    p.push(jewel(edge, 0, 0.823, z, 0.043, 0.068, 0.043))
    return
  }
  const scale = east ? 0.48 : 1
  const lamp = [
    block(brass, 0.413, 0.044, 0.413, 0, 0.025, 0),
    block(ink, 0.355, 0.069, 0.355, 0, 0.073, 0),
    block(wick, 0.289, 0.312, 0.289, 0, 0.243, 0),
    block(ink, 0.381, 0.044, 0.381, 0, 0.416, 0),
    block(edge, 0.41, 0.02, 0.41, 0, 0.442, 0),
    enamel(new T.CylinderGeometry(0.159, 0.42, 0.117, 4).rotateY(PI / 4).translate(0, 0.508, 0), tile),
    block(brass, 0.187, 0.049, 0.187, 0, 0.589, 0),
    jewel(gold, 0, 0.645, 0, 0.06, 0.079, 0.06),
  ]
  for (const s of [-1, 1]) {
    lamp.push(block(pine, 0.019, 0.31, 0.304, s * 0.071, 0.253, 0))
    lamp.push(block(pine, 0.304, 0.31, 0.019, 0, 0.253, s * 0.071))
    lamp.push(block(cedar, 0.322, 0.018, 0.322, 0, 0.249 + s * 0.077, 0))
    for (const t of [-1, 1]) {
      lamp.push(block(ink, 0.038, 0.331, 0.038, s * 0.154, 0.253, t * 0.154))
      lamp.push(
        tube(brass, 0.016, [
          [0, 0.575, 0],
          [s * 0.145, 0.488, t * 0.145],
          [s * 0.273, 0.461, t * 0.273],
          [s * 0.305, 0.518, t * 0.305],
        ]),
      )
    }
  }
  for (const part of lamp) p.push(part.scale(scale, scale, scale).translate(east ? 0 : -0.074, 0.701, z))
}

// Two intertwined hawsers share a sag, hung from scarf knots.
function rope(p: Parts, start: number, length: number, mirror: number) {
  for (const s of [-1, 1]) {
    const path = Array.from({ length: 25 }, (_, i): Point => {
      const t = i / 24
      return [
        s * 0.012 * sin(t * PI * 13),
        0.61 - 0.163 * 4 * t * (1 - t) + s * 0.012 * cos(t * PI * 13),
        start + t * length,
      ]
    })
    p.push(tube(s === 1 ? wheat : brass, 0.017, path))
  }
  for (const s of [-1, 1]) {
    const z = start + length * 0.5
    p.push(
      tube(red, 0.033, [
        [0, 0.465, z + s * 0.037],
        [mirror * 0.088, 0.384, z + s * 0.048],
        [mirror * 0.124, 0.303, z + s * 0.099],
      ]),
    )
  }
  p.push(block(brass, 0.091, 0.07, 0.126, 0, 0.446, start + length * 0.5))
  p.push(jewel(silk, mirror * 0.102, 0.352, start + length * 0.5, 0.025, 0.049, 0.026))
}

function basket(p: Parts, x: number, y: number, z: number, size: number, covered: boolean) {
  const pieces = [
    spun(pine, [0.265, 0], [0.376, 0.437], [0.334, 0.432], [0.244, 0.079], [0, 0.079]),
    hoop(ink, 0.277, 0.022, 0, 0.029, 0),
    hoop(wheat, 0.36, 0.026, 0, 0.433, 0),
  ]
  for (let i = 0; i < 9; i++) {
    pieces.push(
      spun(i % 2 ? cedar : brass, [0.277 + i * 0.011, 0.046 + i * 0.042], [0.293 + i * 0.011, 0.075 + i * 0.042]),
    )
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8
    pieces.push(
      tube(wheat, 0.013, [
        [0, 0.043, 0.287],
        [0, 0.218, 0.331],
        [0, 0.433, 0.369],
      ]).rotateY(a),
    )
  }
  if (covered) {
    pieces.push(spun(cedar, [0.38, 0.423], [0.369, 0.476], [0.238, 0.509], [0, 0.509]))
    for (let i = 0; i < 4; i++) pieces.push(hoop(wheat, 0.075 * (i + 1), 0.016, 0, 0.509 - i * 0.004, 0))
    for (const s of [-1, 1]) pieces.push(block(s === 1 ? red : pine, 0.055, 0.027, 0.801, 0.119 * s, 0.525, 0))
  } else {
    const apricot: Finish = [0xf69b18, 0xfa4c82, 0.27]
    for (let i = 0; i < 15; i++) {
      const r = 0.272 * Math.sqrt(i / 15),
        a = 2.4 * i
      const j = cos(a) * r,
        k = sin(a) * r,
        h = 0.565 - 0.143 * (i / 15)
      pieces.push(enamel(new T.SphereGeometry(0.094, 7, 5).translate(j, h, k), i % 3 === 0 ? red : apricot))
      if (i % 3 === 0) pieces.push(jewel(teal, j + 0.053, h + 0.075, k, 0.064, 0.016, 0.035))
    }
  }
  for (const piece of pieces) p.push(piece.scale(size, size, size).translate(x, y, z))
}

function cargo(p: Parts, sign: number, east: boolean) {
  // Paired loads sit in the unplayable strip on either side of the moorings.
  basket(p, sign * 0.831, 0, 2.02, 1.24, true)
  basket(p, sign * 0.834, 0.641, 2, 0.88, false)
  basket(p, sign * 1.52, 0, 2.359, 1.04, true)
  basket(p, sign * 1.118, 0, 2.83, 0.86, false)
  basket(p, sign * 0.71, 0, 1.251, 0.74, false)
  for (const [x, z] of [
    [0.732, -2.95],
    [1.256, -2.98],
    [0.968, -2.58],
  ])
    basket(p, x * sign, 0, z, 0.69, true)
  const beams: Parts = []
  for (let i = 0; i < 6; i++) {
    const row = i < 3 ? 0 : i < 5 ? 1 : 2
    const x = (row === 0 ? i - 1 : row === 1 ? i - 3.5 : 0) * 0.306
    const y = 0.158 + row * 0.254,
      z = 0.062 * sin(i * 3)
    beams.push(
      enamel(
        new T.CylinderGeometry(0.148, 0.148, 1.986, 12).rotateX(PI / 2).translate(x, y, z),
        i % 2 ? pine : cedar,
      ),
    )
    beams.push(
      enamel(new T.CylinderGeometry(0.125, 0.125, 0.016, 12).rotateX(PI / 2).translate(x, y, z + 0.998), wheat),
    )
    beams.push(enamel(new T.TorusGeometry(0.074, 0.012, 4, 12).translate(x, y, z + 1.006), brass))
    beams.push(jewel(i === 5 ? edge : cedar, x, y, z + 1.012, 0.032, 0.029, 0.009))
  }
  for (const s of [-1, 1]) {
    const z = s * 0.573
    for (const off of [0, 0.042])
      beams.push(
        tube(off === 0 ? red : brass, 0.024, [
          [-0.467, 0.069, z + off],
          [-0.422, 0.332, z + off],
          [-0.12, 0.806, z + off],
          [0.134, 0.806, z + off],
          [0.425, 0.328, z + off],
          [0.467, 0.069, z + off],
        ]),
      )
    beams.push(block(ink, 1.149, 0.079, 0.16, 0, 0.047, z))
  }
  for (const part of beams) p.push(part.rotateY(0.116 * sign).translate(sign * 0.99, 0.062, -1.337))

  // Mooring line loosely coiled on the paving, away from the landing lane.
  for (let i = 0; i < 7; i++) {
    p.push(hoop(i % 2 ? wheat : cedar, 0.128 + i * 0.032, 0.022, sign * 1.841, 0.031 + 0.011 * sin(i * 2), -0.232))
  }
  p.push(
    tube(wheat, 0.02, [
      [sign * 1.84, 0.05, -0.097],
      [sign * 1.69, 0.075, 0.184],
      [sign * 1.424, 0.03, 0.255],
      [sign * 0.87, 0.03, 0.451],
      [sign * 0.355, 0.04, 0.242],
      [sign * 0.18, 0.34, 0.156],
    ]),
  )
  if (east) for (const part of p) part.scale(1, 0.8, 1)
}

export function endGates(scene: T.Scene) {
  const night = uniform(0),
    wickPower = uniform(1)
  const surface = new T.MeshStandardNodeMaterial({ roughness: 0.65, metalness: 0.14, side: T.DoubleSide })
  const tint = mix(attribute('dayTint', 'vec3'), attribute('nightTint', 'vec3'), night)
  surface.colorNode = tint.mul(smoothstep(0, 0.53, positionLocal.y).mul(0.44).add(0.56))
  surface.emissiveNode = tint.mul(attribute('lamp', 'float')).mul(wickPower)
  const shade = new T.MeshBasicNodeMaterial({ color: 0x1a0917, transparent: true, depthWrite: false })
  shade.opacityNode = smoothstep(0.15, 0.5, uv().sub(0.5).length()).oneMinus().mul(0.66)
  for (const east of [false, true]) {
    const sign = east ? 1 : -1,
      x = east ? 54.24 : -0.24
    const parts: Parts = [],
      shadows: Parts = []
    for (let i = 0; i < 12; i++) {
      const z = (i - 5.5) * 0.683
      parts.push(block(i % 3 ? stone : sandstone, 0.331, 0.165, 0.674, 0, 0.075, z))
      parts.push(block(pine, 0.229, 0.063, 0.683, 0, 0.178, z))
      parts.push(block(brass, 0.243, 0.021, 0.683, 0, 0.196, z))
    }
    for (let i = 0; i < 7; i++) {
      const z = (i - 3) * 1.282
      mooring(parts, z, i % 3 === 0, east)
      if (i < 6) rope(parts, z, 1.282, -sign)
    }
    cargo(parts, sign, east)
    const gate = new T.Mesh(mergeGeometries(parts), surface)
    gate.name = east ? 'East moorings' : 'West moorings'
    gate.position.x = x
    gate.castShadow = gate.receiveShadow = true
    scene.add(gate)
    for (const [cx, z, w, d] of [
      [0.95, -1.61, 1.69, 3.05],
      [1.11, 2.29, 2.41, 2.36],
      [0.88, -2.9, 1.89, 1.25],
      [0, 0, 0.664, 10.5],
      [0, 2.75, 0.669, 4.39],
      [0, -2.75, 0.669, 4.39],
    ]) {
      shadows.push(new T.PlaneGeometry(w, d).rotateX(-PI / 2).translate(sign * cx, 0.006, z))
    }
    const foot = new T.Mesh(mergeGeometries(shadows), shade)
    foot.position.x = x
    scene.add(foot)
  }
  return (amount: number, t: number) => {
    night.value = amount
    wickPower.value = (0.69 + 0.46 * amount) * (1 + 0.052 * sin(t * 3.73) + 0.03 * sin(t * 8.28))
  }
}
