import * as T from 'three/webgpu'
import { attribute, color, normalView, smoothstep, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Place = {
  id: 'jewel' | 'gear' | 'supplies' | 'inn' | 'pet'
  position: T.Vector3
  angle: number
}
type XYZ = [number, number, number]
type Ring = [radius: number, y: number]
const { cos, sin, PI } = Math
const { clamp, damp, lerp } = T.MathUtils
const sides = [-1, 1]
const up = new T.Vector3(0, 1, 0)
const black = 0x15121d,
  graphite = 0x202535,
  steel = 0x63718a,
  gold = 0xe5ab57
const leather = 0x653831,
  ivory = 0xfdeccf,
  white = 0xfff9e8,
  vermilion = 0xb32b24
const cyan = 0x53fff3,
  garnet = 0xff495e,
  teal = 0x148b80,
  indigo = 0x313047

// Bake small painted parts to one indexed mesh per moving joint. The same
// material draws both woven fabric and self-lit details on the night models.
class Figure {
  private pieces: T.BufferGeometry[] = []
  add(g: T.BufferGeometry, hex: number, glow = 0) {
    const c = new T.Color(hex)
    const n = g.getAttribute('position').count
    const tint = new T.BufferAttribute(new Float32Array(n * 3), 3)
    for (let i = 0; i < n; i++) tint.setXYZ(i, c.r, c.g, c.b)
    g.setAttribute('pigment', tint)
    g.setAttribute('lightLevel', new T.BufferAttribute(new Float32Array(n).fill(glow), 1))
    this.pieces.push(g)
  }
  oval(hex: number, at: XYZ, size: XYZ, roll = 0, glow = 0) {
    this.add(
      new T.SphereGeometry(1, 10, 6)
        .scale(...size)
        .rotateZ(roll)
        .translate(...at),
      hex,
      glow,
    )
  }
  block(hex: number, at: XYZ, size: XYZ, roll = 0, glow = 0) {
    this.add(new T.BoxGeometry(...size).rotateZ(roll).translate(...at), hex, glow)
  }
  pin(hex: number, a: XYZ, b: XYZ, base: number, tip = base, glow = 0) {
    const start = new T.Vector3(...a),
      axis = new T.Vector3(...b).sub(start)
    const tube = new T.CylinderGeometry(tip, base, axis.length(), 8)
    start.addScaledVector(axis, 0.5)
    tube.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
    this.add(tube.translate(start.x, start.y, start.z), hex, glow)
  }
  band(hex: number, at: XYZ, radius: number, tube: number, tilt = PI / 2, glow = 0) {
    this.add(new T.TorusGeometry(radius, tube, 5, 16).rotateX(tilt).translate(...at), hex, glow)
  }
  turned(hex: number, rings: Ring[], depth = 1, center: XYZ = [0, 0, 0], segments = 16) {
    const shape = new T.LatheGeometry(
      rings.map(([r, y]) => new T.Vector2(r, y)),
      segments,
    )
    this.add(shape.scale(1, 1, depth).translate(...center), hex)
  }
  legs(material: T.Material, parent: T.Group) {
    const legs = new T.InstancedMesh(mergeGeometries(this.pieces), material, 4)
    legs.castShadow = legs.receiveShadow = true
    legs.frustumCulled = false
    legs.instanceMatrix.setUsage(T.DynamicDrawUsage)
    parent.add(legs)
    return legs
  }
  finish(material: T.Material, parent: T.Group) {
    const mesh = new T.Mesh(mergeGeometries(this.pieces), material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}

const palettes = {
  jewel: [0x643162, 0xb75691, 0xff81ef],
  gear: [0x643329, 0xbe5032, 0xff8039],
  supplies: [0x316354, 0x6c9c6c, 0x7af78f],
  inn: [0x87272d, 0xd45033, 0xff4675],
  pet: [0x215467, 0x3db4ac, cyan],
}

// The hat, hands and object held are important at the high camera angle.
// Their silhouettes identify a trade even when the labels are hidden.
function keeper(id: Place['id'], night: boolean, material: T.Material, parent: T.Group) {
  const p = new Figure()
  const [cloth, silk, light] = palettes[id]
  const smith = id === 'gear',
    herbalist = id === 'supplies',
    host = id === 'inn',
    jeweler = id === 'jewel'
  const woman = jeweler || id === 'pet'
  const skin = smith ? 0xbb714b : herbalist ? 0xd99468 : 0xf1b98e
  const hair = herbalist ? 0xe5d9c9 : id === 'pet' ? 0x743624 : 0x251925
  const jacket = night ? graphite : cloth
  const trim = night ? light : gold,
    luminous = night ? 0.85 : 0
  const w = smith ? 0.272 : host ? 0.255 : 0.205
  const waist = smith || host ? 0.21 : 0.155
  const hem = night ? 0.76 : smith ? 0.675 : 0.27
  const face = 1.505
  for (const s of sides) {
    const foot = s * (smith ? 0.159 : 0.114)
    p.pin(night ? graphite : indigo, [foot, 0.1, 0], [s * 0.109, 0.89, 0], 0.074, 0.118)
    p.pin(black, [foot, 0.074, 0], [foot, 0.346, 0], 0.069, 0.081)
    p.oval(black, [foot, 0.067, 0.045], [0.081, 0.067, 0.158])
    p.pin(trim, [foot, 0.307, 0], [foot, 0.325, 0], 0.085, 0.086, luminous)
  }
  const bottom = night ? w + 0.026 : w + 0.088
  p.turned(
    jacket,
    [
      [0.02, hem],
      [bottom, hem],
      [bottom - 0.007, hem + 0.052],
      [waist, 0.926],
      [waist + 0.006, 1.036],
      [w, 1.266],
      [0.155, 1.336],
      [0.078, 1.358],
      [0, 1.358],
    ],
    0.81,
  )
  p.turned(
    night ? steel : silk,
    [
      [bottom + 0.002, hem + 0.015],
      [bottom + 0.001, hem + 0.061],
    ],
    0.82,
  )
  if (!night) {
    p.pin(silk, [-0.103, 1.336, 0.075], [0.136, 1.077, 0.112], 0.044, 0.035)
    p.pin(ivory, [0.106, 1.34, 0.065], [-0.108, 1.063, 0.12], 0.036, 0.026)
    p.pin(silk, [0.143, 1.33, 0.057], [-0.062, 1.008, 0.139], 0.036, 0.024)
  } else {
    p.turned(
      silk,
      [
        [0.131, 1.27],
        [0.183, 1.37],
        [0.159, 1.4],
        [0.105, 1.39],
      ],
      0.86,
    )
    p.pin(trim, [0, 1.33, 0.151], [0, 1.069, 0.133], 0.011, 0.01, luminous)
  }
  p.turned(
    night ? black : leather,
    [
      [waist + 0.015, 0.906],
      [waist + 0.019, 1.01],
    ],
    0.83,
  )
  p.block(gold, [0, 0.956, (waist + 0.02) * 0.83], [0.133, 0.074, 0.027])
  p.block(night ? light : teal, [0, 0.956, (waist + 0.02) * 0.83 + 0.02], [0.053, 0.05, 0.018], PI / 4, luminous)
  if (smith || host) {
    p.block(smith ? leather : ivory, [0, 0.707, 0.209], [0.341, 0.42, 0.045])
    p.block(smith ? gold : vermilion, [0, 0.555, 0.235], [0.343, 0.023, 0.009])
    if (smith) {
      p.block(0x47322b, [0, 1.139, 0.21], [0.323, 0.335, 0.055])
      for (const s of sides) {
        p.pin(leather, [s * 0.142, 1.33, 0], [s * 0.123, 1.251, 0.236], 0.026)
        p.oval(gold, [s * 0.125, 1.27, 0.242], [0.02, 0.02, 0.012])
      }
    }
  }
  p.pin(skin, [0, 1.305, 0], [0, 1.471, 0.02], 0.073)
  p.oval(skin, [0, face, 0.02], [0.121, 0.156, 0.123])
  p.oval(hair, [0, face + 0.034, -0.025], [0.145, 0.16, 0.134])
  p.oval(hair, [0, face + 0.121, 0.026], [0.141, 0.087, 0.106])
  p.oval(skin, [0, face - 0.033, 0.142], [0.014, 0.018, 0.014])
  p.pin(0x974642, [-0.024, face - 0.068, 0.121], [0.024, face - 0.068, 0.121], 0.006)
  for (const s of sides) {
    p.oval(black, [s * 0.046, face, 0.135], [0.014, 0.017, 0.009])
    p.oval(ivory, [s * 0.047, face + 0.005, 0.143], [0.005, 0.005, 0.004])
    p.oval(hair, [s * 0.046, face + 0.028, 0.138], [0.035, 0.007, 0.006], s * (smith ? 0.29 : -0.14))
    p.oval(skin, [s * 0.119, face - 0.017, 0.011], [0.02, 0.035, 0.024])
    if (woman) {
      p.oval(hair, [s * 0.11, face + 0.013, 0.067], [0.02, 0.109, 0.037], s * 0.112)
      p.pin(gold, [s * 0.136, face - 0.032, 0.054], [s * 0.136, face - 0.102, 0.054], 0.006)
      p.oval(trim, [s * 0.136, face - 0.109, 0.054], [0.015, 0.025, 0.015], 0, luminous)
    }
    if (herbalist || smith || host) {
      p.oval(hair, [s * 0.038, face - 0.059, 0.132], [0.055, 0.018, 0.019], -s * 0.185)
    }
  }
  if (herbalist || smith) {
    p.oval(hair, [0, face - 0.112, 0.073], [0.103, 0.063, 0.078])
    p.pin(hair, [0, face - 0.113, 0.076], [0, herbalist ? 1.18 : 1.31, 0.18], 0.081, 0.014)
  }
  if (jeweler || host) {
    p.oval(hair, [0, 1.703, -0.051], [0.089, 0.116, 0.099])
    p.band(trim, [0, 1.689, -0.051], 0.09, 0.013, PI / 2, luminous)
    p.pin(gold, [-0.19, 1.681, -0.032], [0.192, 1.737, -0.032], 0.008)
    p.oval(trim, [0.195, 1.737, -0.032], [0.022, 0.031, 0.028], 0, luminous)
    if (jeweler) {
      p.oval(hair, [0, 1.359, -0.155], [0.123, 0.268, 0.08])
      for (let i = -2; i <= 2; i++)
        p.oval(
          i === 0 ? trim : silk,
          [i * 0.054, 1.684 - 0.019 * Math.abs(i), 0.098],
          [0.024, 0.077, 0.021],
          -0.41 * i,
          luminous,
        )
    }
  }
  if (smith) {
    p.pin(vermilion, [0, 1.554, 0], [0, 1.607, 0], 0.154, 0.151)
    p.pin(vermilion, [0.123, 1.583, -0.064], [0.307, 1.473, -0.245], 0.05, 0.014)
  }
  if (herbalist) {
    if (!night) {
      p.turned(0xb17a40, [
        [0, 1.576],
        [0.342, 1.564],
        [0.348, 1.582],
        [0.053, 1.776],
        [0, 1.796],
      ])
      p.band(0xe1bd7b, [0, 1.59, 0], 0.333, 0.013)
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6
        p.pin(0xe0af68, [0, 1.794, 0], [sin(a) * 0.342, 1.58, cos(a) * 0.342], 0.005)
      }
    }
    p.block(night ? steel : leather, [0, 1.108, -0.231], [0.446, 0.666, 0.24])
    for (const s of sides) {
      p.pin(
        night ? silk : 0x69934e,
        [s * 0.193, 1.266, -0.205],
        [s * 0.259, 1.605, -0.177],
        0.054,
        0.037,
        luminous,
      )
      p.band(trim, [s * 0.248, 1.557, -0.182], 0.042, 0.008, PI / 2, luminous)
    }
  }
  if (id === 'pet') {
    for (const s of sides) {
      p.oval(hair, [s * 0.117, 1.643, -0.045], [0.082, 0.086, 0.081])
      p.pin(night ? white : ivory, [s * 0.105, 1.64, 0.01], [s * 0.18, 1.818, 0.023], 0.072, 0.003)
      p.pin(silk, [s * 0.11, 1.664, 0.055], [s * 0.164, 1.785, 0.037], 0.038, 0.003, luminous)
    }
    p.band(0xf77a2e, [0, 1.342, 0], 0.145, 0.05)
  }
  if (night) {
    p.block(black, [0, face + 0.01, 0.134], [0.23, 0.076, 0.061], -0.054)
    p.block(trim, [0, face + 0.012, 0.167], [0.205, 0.013, 0.009], -0.054, 1.4)
    for (const s of sides) {
      p.oval(steel, [s * 0.14, face, 0.007], [0.04, 0.078, 0.065])
      p.oval(trim, [s * 0.177, face, 0.007], [0.009, 0.047, 0.039], 0, 0.92)
    }
  }

  const left: XYZ = smith
    ? [0.354, 0.926, 0.161]
    : herbalist
      ? [0.313, 1.002, 0.219]
      : host
        ? [0.254, 1.131, 0.261]
        : [0.13, 1.096, 0.294]
  const right: XYZ = smith
    ? [-0.324, 1.114, 0.299]
    : host
      ? [-0.256, 0.902, 0.067]
      : herbalist
        ? [-0.159, 1.107, 0.293]
        : [-0.13, 1.096, 0.294]
  for (const s of sides) {
    const shoulder: XYZ = [s * w, 1.245, 0]
    const elbow: XYZ = [s * (w + 0.084), 0.97, 0.07]
    const hand = s > 0 ? left : right
    p.oval(jacket, shoulder, [0.116, 0.102, 0.114])
    p.pin(jacket, shoulder, elbow, 0.113, smith ? 0.079 : 0.101)
    p.oval(smith ? skin : jacket, elbow, [0.09, 0.097, 0.09])
    p.pin(night ? steel : smith ? skin : silk, elbow, hand, 0.09, smith ? 0.052 : 0.077)
    p.pin(
      trim,
      hand,
      [lerp(hand[0], elbow[0], 0.17), lerp(hand[1], elbow[1], 0.17), lerp(hand[2], elbow[2], 0.17)],
      0.076,
      0.079,
      luminous,
    )
    p.oval(night || smith ? black : skin, hand, [0.058, 0.064, 0.067])
  }
  if (smith) {
    p.pin(leather, [-0.305, 0.823, 0.356], [-0.35, 1.496, 0.24], 0.026)
    p.block(night ? steel : indigo, [-0.35, 1.46, 0.24], [0.368, 0.175, 0.159], 0.09)
    p.block(trim, [-0.502, 1.445, 0.24], [0.053, 0.182, 0.163], 0.09, luminous)
    p.block(trim, [-0.22, 1.47, 0.24], [0.021, 0.179, 0.161], 0.09, luminous)
  } else if (herbalist) {
    p.pin(night ? steel : leather, [0.363, 0, 0.27], [0.31, 1.599, 0.206], 0.024)
    p.oval(trim, [0.31, 1.603, 0.206], [0.043, 0.06, 0.043], 0, luminous)
    p.oval(0xea8e3d, [-0.16, 1.206, 0.307], [0.083, 0.097, 0.083])
    p.oval(night ? trim : 0xe8ae56, [-0.16, 1.309, 0.307], [0.053, 0.053, 0.053], 0, luminous)
    p.pin(vermilion, [-0.16, 1.331, 0.307], [-0.16, 1.394, 0.307], 0.024)
  } else {
    const x = host ? 0.26 : 0
    p.pin(night ? steel : leather, [x, 1.132, 0.298], [x, 1.171, 0.298], 0.195, 0.217)
    p.band(trim, [x, 1.166, 0.298], 0.212, 0.009, PI / 2, luminous)
    if (jeweler) {
      p.turned(
        night ? light : teal,
        [
          [0, 1.17],
          [0.129, 1.303],
          [0.082, 1.386],
          [0, 1.386],
        ],
        1,
        [0, 0, 0.303],
        6,
      )
      for (let i = 0; i < 6; i++)
        p.pin(
          trim,
          [0, 1.17, 0.303],
          [0.129 * sin((i * PI) / 3), 1.303, 0.303 + 0.129 * cos((i * PI) / 3)],
          0.007,
          0.006,
          luminous,
        )
    } else if (host) {
      for (const s of sides) {
        p.pin(ivory, [x + s * 0.081, 1.166, 0.316], [x + s * 0.081, 1.261, 0.316], 0.04, 0.06)
        p.pin(
          night ? light : leather,
          [x + s * 0.081, 1.261, 0.316],
          [x + s * 0.081, 1.267, 0.316],
          0.048,
          0.048,
          luminous,
        )
      }
    } else {
      // A tiny sleeping kit echoes the recruitable companion.
      p.oval(ivory, [0, 1.226, 0.292], [0.154, 0.083, 0.087])
      p.oval(white, [0.065, 1.289, 0.328], [0.087, 0.078, 0.083])
      for (const s of sides) {
        p.pin(white, [0.065 + s * 0.043, 1.337, 0.324], [0.065 + s * 0.077, 1.422, 0.324], 0.042, 0.002)
        p.oval(night ? cyan : black, [0.065 + s * 0.029, 1.295, 0.403], [0.012, 0.008, 0.007], 0, luminous)
      }
    }
  }
  const mesh = p.finish(material, parent)
  mesh.name = (night ? 'Night-' : 'Day-') + id
  mesh.scale.setScalar(woman ? 0.945 : smith ? 1.06 : 1)
  return mesh
}

function group(parent: T.Group, x = 0, y = 0, z = 0) {
  const item = new T.Group()
  item.position.set(x, y, z)
  parent.add(item)
  return item
}

function snowFox(parent: T.Group, material: T.Material) {
  const root = group(parent)
  root.name = 'Snow fox'
  const body = group(root)
  const coat = new Figure()
  coat.oval(ivory, [0, 0.309, -0.024], [0.134, 0.144, 0.302])
  coat.oval(white, [0, 0.384, 0.151], [0.158, 0.179, 0.161])
  coat.oval(white, [0, 0.36, -0.076], [0.123, 0.113, 0.229])
  for (const s of sides) {
    coat.pin(white, [s * 0.066, 0.415, 0.182], [s * 0.162, 0.275, 0.12], 0.086, 0.001)
    coat.pin(ivory, [s * 0.073, 0.37, 0.16], [s * 0.138, 0.261, 0.209], 0.051, 0.001)
  }
  // A red knot, a brass bell and two short scarf ends break up the pale fur.
  coat.band(vermilion, [0, 0.477, 0.18], 0.144, 0.045, PI / 2 + 0.21)
  coat.band(0xe63e29, [0, 0.489, 0.183], 0.163, 0.021, PI / 2 + 0.21)
  coat.oval(0xf1a834, [0, 0.41, 0.36], [0.039, 0.043, 0.039])
  coat.pin(vermilion, [-0.118, 0.477, 0.148], [-0.172, 0.422, -0.137], 0.046, 0.024)
  coat.pin(0xe63e29, [-0.118, 0.477, 0.148], [-0.161, 0.495, -0.094], 0.044, 0.027)
  coat.finish(material, body)

  const head = group(body, 0, 0.579, 0.227)
  const face = new Figure()
  face.oval(white, [0, 0, 0], [0.171, 0.152, 0.158])
  face.oval(ivory, [0, -0.048, 0.125], [0.095, 0.071, 0.106])
  face.oval(black, [0, -0.027, 0.224], [0.037, 0.024, 0.022])
  face.oval(vermilion, [0, 0.084, 0.131], [0.013, 0.033, 0.01])
  for (const s of sides) {
    face.pin(white, [s * 0.07, 0.018, 0.032], [s * 0.206, -0.047, -0.064], 0.094, 0.004)
    face.pin(ivory, [s * 0.09, -0.029, 0.015], [s * 0.168, -0.105, -0.049], 0.068, 0.003)
    face.pin(white, [s * 0.099, 0.081, -0.025], [s * 0.172, 0.278, -0.046], 0.085, 0.004)
    face.pin(0xc65238, [s * 0.111, 0.116, 0.022], [s * 0.161, 0.249, -0.025], 0.051, 0.002)
    face.pin(0x8f3528, [s * 0.167, 0.257, -0.045], [s * 0.179, 0.289, -0.047], 0.018, 0.002)
    face.oval(0xb75a20, [s * 0.081, 0.017, 0.133], [0.03, 0.035, 0.026], -0.25 * s)
    face.oval(black, [s * 0.077, 0.019, 0.146], [0.022, 0.028, 0.02])
    face.oval(white, [s * 0.077, 0.031, 0.164], [0.007, 0.008, 0.005], 0, 0.28)
    face.oval(vermilion, [s * 0.124, -0.015, 0.098], [0.034, 0.009, 0.011], s * 0.39)
  }
  face.finish(material, head)

  const bush = group(body, 0, 0.337, -0.208)
  const fur = new Figure()
  fur.pin(ivory, [0, 0, 0], [0, 0.037, -0.214], 0.05, 0.122)
  fur.oval(white, [0, 0.118, -0.294], [0.134, 0.148, 0.177])
  fur.pin(white, [0, 0.142, -0.32], [0, 0.332, -0.52], 0.136, 0.025)
  fur.pin(0xe8a054, [0, 0.268, -0.46], [0, 0.412, -0.494], 0.067, 0.002)
  for (const s of sides) {
    fur.pin(white, [s * 0.061, 0.155, -0.268], [s * 0.143, 0.263, -0.401], 0.067, 0.004)
    fur.pin(ivory, [s * 0.043, 0.106, -0.321], [s * 0.09, 0.151, -0.519], 0.068, 0.002)
  }
  fur.finish(material, bush)

  // Reuse the geometry across all four legs. Each diagonal pair shares
  // a stance phase, with the front and hind joints bending opposite ways.
  const top = new Figure(),
    lower = new Figure(),
    paw = new Figure()
  top.oval(ivory, [0, -0.033, 0], [0.063, 0.115, 0.074])
  top.pin(ivory, [0, -0.061, 0], [0, -0.151, 0], 0.053, 0.038)
  lower.pin(0xd4ae83, [0, 0.015, 0], [0, -0.151, 0], 0.039, 0.026)
  lower.pin(0x793a29, [0, -0.089, 0], [0, -0.157, 0], 0.031, 0.028)
  paw.oval(0x62332c, [0, 0, 0.021], [0.036, 0.031, 0.054])
  const thighs = top.legs(material, body),
    shins = lower.legs(material, body),
    feet = paw.legs(material, body)
  const m = new T.Matrix4()
  return (future: boolean, t: number, step: number, stride: number, weight: number, run: number) => {
    root.visible = !future
    if (!root.visible) return
    const beat = sin(step * 4 * PI)
    body.position.y = 0.009 * sin(t * 3) + (0.012 + 0.014 * run) * weight * beat
    head.rotation.set(
      0.1 * weight - 0.17 + 0.05 * sin(t * 3),
      0.18 * cos(t * 1.6) * (1 - weight),
      0.07 * sin(t * 1.9),
    )
    bush.rotation.y = 0.38 * sin(t * 3.2) + 0.16 * weight * sin(step * 2 * PI)
    bush.rotation.x = 0.17 * sin(t * 4.2) - 0.22 * weight
    const support = 0.45 - 0.22 * run
    for (let i = 0; i < 4; i++) {
      const end = i % 2 === 0 ? -1 : 1,
        side = i < 2 ? -1 : 1
      const x = 0.084 * side,
        y = 0.281,
        z = 0.17 * end
      const u = (step + (side === end ? 0 : 0.5)) % 1
      const swing = clamp((u - support) / (1 - support), 0, 1)
      const travel = u < support ? 0.5 - u / support : -0.5 * cos(swing * PI)
      const drop = y + body.position.y - 0.032 - weight * (0.065 + 0.041 * run) * sin(swing * PI)
      const reach = Math.sqrt(Math.max(0, 0.3 ** 2 - drop ** 2))
      const advance = clamp(travel * stride * support * weight, -reach, reach)
      const bend = end * Math.acos(Math.min(1, Math.hypot(drop, advance) / 0.3))
      const lift = -Math.atan2(advance, drop) + bend
      thighs.setMatrixAt(i, m.makeRotationX(lift).setPosition(x, y, z))
      shins.setMatrixAt(
        i,
        m.makeRotationX(lift - 2 * bend).setPosition(x, y - 0.15 * cos(lift), z - 0.15 * sin(lift)),
      )
      feet.setMatrixAt(i, m.makeTranslation(x, y - drop, z + advance))
    }
    thighs.instanceMatrix.needsUpdate = shins.instanceMatrix.needsUpdate = feet.instanceMatrix.needsUpdate = true
  }
}

function courierDrone(parent: T.Group, material: T.Material) {
  const root = group(parent)
  root.name = 'Relay drone'
  const armor = new Figure()
  armor.oval(graphite, [0, 0, 0], [0.198, 0.181, 0.202])
  armor.oval(white, [0, 0.055, -0.031], [0.206, 0.158, 0.197])
  armor.oval(black, [0, 0.018, 0.117], [0.178, 0.123, 0.142])
  armor.band(vermilion, [0, -0.106, 0], 0.145, 0.034)
  armor.band(garnet, [0, -0.093, 0], 0.173, 0.008, PI / 2, 1)
  armor.pin(steel, [0, -0.107, 0], [0, -0.187, 0], 0.118, 0.102)
  armor.band(cyan, [0, -0.175, 0], 0.104, 0.018, PI / 2, 1.5)
  armor.block(0xf06a2d, [0, 0.21, -0.03], [0.044, 0.013, 0.079])
  for (const s of sides) {
    armor.oval(cyan, [s * 0.064, 0.04, 0.247], [0.022, 0.042, 0.015], s * 0.08, 1.58)
    armor.pin(steel, [s * 0.122, 0.136, 0.019], [s * 0.188, 0.307, -0.062], 0.054, 0.004)
    armor.pin(cyan, [s * 0.139, 0.161, 0.063], [s * 0.179, 0.266, -0.013], 0.017, 0.004, 0.84)
    armor.pin(black, [s * 0.153, 0.009, -0.019], [s * 0.337, 0.071, -0.007], 0.042, 0.032)
    armor.band(graphite, [s * 0.316, 0.072, -0.014], 0.13, 0.033)
    armor.band(white, [s * 0.316, 0.096, -0.014], 0.133, 0.02)
    armor.band(cyan, [s * 0.316, 0.056, -0.014], 0.151, 0.009, PI / 2, 1.56)
    armor.pin(steel, [s * 0.316, 0.014, -0.014], [s * 0.316, 0.109, -0.014], 0.043, 0.034)
    armor.pin(cyan, [s * 0.316, 0.109, -0.014], [s * 0.316, 0.113, -0.014], 0.026, 0.026, 1.2)
    armor.pin(steel, [s * 0.108, 0.033, -0.1], [s * 0.108, 0.033, -0.245], 0.058, 0.053)
    armor.band(cyan, [s * 0.108, 0.033, -0.247], 0.046, 0.011, 0, 1.2)
  }
  armor.finish(material, root)
  const fan = new Figure(),
    jets = new Figure()
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * PI) / 3
    fan.pin(steel, [0, 0, 0], [0.112 * cos(a), 0, 0.112 * sin(a)], 0.02, 0.009)
  }
  for (const s of sides) jets.pin(cyan, [s * 0.108, 0.033, 0], [s * 0.108, 0.033, -1], 0.038, 0.001, 0.97)
  const left = fan.finish(material, root)
  const right = left.clone()
  root.add(right)
  left.position.set(-0.316, 0.079, -0.014)
  right.position.set(0.316, 0.079, -0.014)
  const plume = jets.finish(material, root)
  plume.position.z = -0.246
  plume.castShadow = false
  return (future: boolean, t: number, weight: number, reduced: boolean) => {
    root.visible = future
    if (!future) return
    root.position.y = reduced ? 1.06 : 1.06 + 0.073 * sin(t * 3.2)
    root.rotation.set(0.31 * weight, 0, reduced ? 0 : 0.061 * sin(t * 2.1))
    left.rotation.y = t * 21
    right.rotation.y = -t * 21
    plume.visible = !reduced
    plume.scale.z = 0.077 + 0.38 * weight + 0.021 * sin(t * 24)
  }
}

export function companions(scene: T.Scene) {
  const surface = new T.MeshStandardNodeMaterial({ roughness: 0.66, metalness: 0.07 })
  const tint = attribute('pigment', 'vec3')
  surface.colorNode = tint
  surface.emissiveNode = tint
    .mul(attribute('lightLevel', 'float'))
    .add(color('#ffdfbb').mul(normalView.z.abs().oneMinus().pow(3)).mul(0.065))
  const flat = new T.MeshBasicNodeMaterial({ color: 0x21142a, transparent: true, depthWrite: false })
  flat.opacityNode = smoothstep(0.036, 0.49, uv().sub(0.5).length()).oneMinus().mul(0.5)
  const pad = new T.PlaneGeometry(1, 1).rotateX(-PI / 2)
  const crowd = new T.Group()
  const buddy = new T.Group()
  scene.add(crowd, buddy)
  const shadows = new T.InstancedMesh(pad, flat, Object.keys(palettes).length)
  shadows.count = 0
  shadows.frustumCulled = false
  crowd.add(shadows)
  const petShade = new T.Mesh(pad, flat)
  petShade.position.y = 0.012
  buddy.add(petShade)
  const fox = snowFox(buddy, surface)
  const drone = courierDrone(buddy, surface)
  const stalls = new Map<Place['id'], { base: T.Group; day: T.Mesh; night: T.Mesh }>()
  const anchor = new T.Vector3(),
    goal = new T.Vector3(),
    step = new T.Vector3()
  let init = false,
    phase = 0,
    pace = 0
  function reset() {
    init = false
    phase = pace = 0
    buddy.visible = false
  }
  reset()
  crowd.visible = false
  return {
    reset,
    setShops(places: Place[]) {
      for (const stall of stalls.values()) stall.base.visible = false
      const m = new T.Matrix4().makeScale(0.87, 1, 0.69)
      shadows.count = 0
      for (const { id, position, angle } of places) {
        let stall = stalls.get(id)
        if (!stall) {
          const base = group(crowd)
          stall = { base, day: keeper(id, false, surface, base), night: keeper(id, true, surface, base) }
          stalls.set(id, stall)
        }
        stall.base.position.copy(position)
        stall.base.rotation.y = angle
        stall.base.visible = true
        if (shadows.count < Object.keys(palettes).length)
          shadows.setMatrixAt(shadows.count++, m.setPosition(position.x, position.y + 0.012, position.z))
      }
      shadows.instanceMatrix.needsUpdate = true
    },
    update(
      player: T.Vector3,
      angle: number,
      future: boolean,
      time: number,
      dt: number,
      showShops: boolean,
      hasCompanion: boolean,
      reduced: boolean,
      constrain?: (p: T.Vector3) => void,
    ) {
      const t = reduced ? 0 : time
      crowd.visible = showShops
      if (showShops) {
        let index = 0
        for (const { day, night } of stalls.values()) {
          day.visible = !future
          night.visible = future
          const actor = future ? night : day
          actor.rotation.y = reduced ? 0 : 0.075 * sin(0.82 * t + index * 2.3)
          index++
        }
      }
      if (!hasCompanion) return reset()
      const pos = buddy.position
      const snap = !init || pos.distanceToSquared(player) > 25
      if (snap) {
        // Start off the player's shoulder. Turning in place shouldn't make
        // the companion orbit the player, so retain the anchor until moving.
        anchor.copy(player).setY(0)
        pos.set(
          player.x - 0.62 * cos(angle) - 0.73 * sin(angle),
          0,
          player.z + 0.62 * sin(angle) - 0.73 * cos(angle),
        )
        goal.copy(pos)
        buddy.rotation.y = angle
        init = true
      }
      buddy.visible = true
      const moved = step.subVectors(player, anchor).setY(0).length()
      const delta = clamp(dt, 0, 0.075)
      const beforeX = pos.x,
        beforeZ = pos.z
      if (delta > 0 && moved > 0.001) {
        step.divideScalar(moved)
        anchor.set(player.x, 0, player.z)
        // Follow the actual travelled direction. Backpedalling and dashes
        // then leave the familiar on its original side of the player's path.
        const side = (pos.x - player.x) * step.z - (pos.z - player.z) * step.x >= 0 ? 1 : -1
        goal.set(
          player.x - 0.56 * step.x + 0.52 * step.z * side,
          0,
          player.z - 0.56 * step.z - 0.52 * step.x * side,
        )
      }
      const distance = pos.distanceTo(goal)
      if (distance > 0.002) pos.lerp(goal, Math.min(1 - Math.exp(-8 * delta), (6 * delta) / distance))
      const separation = step.subVectors(pos, player).setY(0).length()
      if (separation < 0.71 && delta > 0) {
        if (separation < 0.001) step.set(cos(angle), 0, -sin(angle))
        pos.add(step.setLength((0.71 - separation) * (1 - Math.exp(-13 * delta))))
      }
      constrain?.(pos)
      const travel = Math.hypot(pos.x - beforeX, pos.z - beforeZ)
      const speed = delta > 0 && !snap ? travel / delta : 0
      const yaw =
        speed > 0.14
          ? Math.atan2(pos.x - beforeX, pos.z - beforeZ)
          : Math.atan2(player.x - pos.x, player.z - pos.z)
      const turn = yaw - buddy.rotation.y
      buddy.rotation.y +=
        Math.atan2(sin(turn), cos(turn)) * (snap ? 1 : 1 - Math.exp(-(speed > 0.14 ? 13 : 2.7) * delta))
      pace = damp(pace, speed, 16, delta)
      const run = T.MathUtils.smoothstep(pace, 1.85, 4.7)
      const stride = lerp(0.758, 1.39, run)
      if (!snap) phase = (phase + travel / stride) % 1
      const weight = T.MathUtils.smoothstep(pace, 0.02, 0.95)
      petShade.scale.set(0.71, 1, future ? 0.56 : 0.94)
      fox(future, t, phase, stride, weight, run)
      drone(future, t, weight, reduced)
    },
  }
}
