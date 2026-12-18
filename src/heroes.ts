import type { Locomotion, LabSettings } from './locomotion'
import * as T from 'three/webgpu'
import { color, normalView, positionViewDirection, positionLocal, sin as wave } from 'three/tsl'

// Measurements are metres. Local +Z faces forward. Each articulated part has
// one vertex-coloured surface, even when built from dozens of separate pieces.
type V = [number, number, number]
type Ring = [y: number, rx: number, rz: number, z?: number, x?: number, shade?: number]
const { PI, sin, cos } = Math
const tau = 2 * PI
const ink = '#191620',
  hair = '#20191e',
  sheen = '#493835',
  leather = '#513329'
const steel = '#595b6d',
  brass = '#dda865',
  jade = '#4e8a82',
  robe = '#305354'
const white = '#fce6bf',
  navy = '#283244',
  black = '#191d28',
  red = '#d9532e'
const skin = '#f6c3a1',
  cyan = '#6afffa'
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
function joint(parent: T.Object3D, x: number, y: number, z: number) {
  const group = new T.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

class Part {
  private positions: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  grid(
    rows: number,
    columns: number,
    loop: boolean,
    color: string,
    at: (i: number, j: number) => [number, number, number, number],
  ) {
    const start = this.positions.length / 3
    const c = new T.Color(color)
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < columns; j++) {
        const [x, y, z, shade] = at(i, j)
        this.positions.push(x, y, z)
        this.colors.push(c.r * shade, c.g * shade, c.b * shade)
        if (i === rows - 1 || (!loop && j === columns - 1)) continue
        const a = start + i * columns + j
        const b = start + i * columns + ((j + 1) % columns)
        this.indices.push(a, b, b + columns, a, b + columns, a + columns)
      }
  }
  // Lower to upper tailoring profile. Pleats are cut into the cross section.
  shape(color: string, rings: Ring[], pleat = 0, n = 20) {
    this.grid(rings.length, n, true, color, (i, j) => {
      const [y, rx, rz, dz = 0, dx = 0, light = 1] = rings[i]
      const a = (tau * j) / n
      const crease = sin(6 * a + y * 14) * 0.65 + cos(9 * a - y * 9) * 0.35
      // Pick out the ridge and occlude the folds of gathered fabric. Uneven
      // ring heights keep cuffs and folds from reading as lathed cylinders.
      const drape = pleat * (0.071 * sin(3 * a + 7 * y) + 0.036 * cos(6 * a - y * 21))
      const r = 1 + pleat * crease
      const shade = 1 + pleat * (4.6 * crease + cos(4 * a - y * 38))
      return [dx + rx * sin(a) * r, y + drape, dz + rz * cos(a) * r, light * shade]
    })
  }
  oval(color: string, p: V, size: V) {
    this.shape(
      color,
      Array.from({ length: 9 }, (_, i): Ring => {
        const a = (PI * i) / 8 - PI / 2
        return [p[1] + size[1] * sin(a), size[0] * cos(a), size[2] * cos(a), p[2], p[0]]
      }),
      0,
      12,
    )
  }
  // Tapered swept curve for locks of hair, piping, straps and the scabbard.
  cord(color: string, radius: number, points: V[], tip = 1, flat = 1) {
    const curve = new T.CatmullRomCurve3(points.map((p) => v(...p)))
    const steps = points.length === 2 ? 1 : points.length * 2
    const { normals, binormals } = curve.computeFrenetFrames(steps, false)
    const path = curve.getPoints(steps)
    this.grid(steps + 1, 7, true, color, (i, j) => {
      const a = (j * tau) / 7
      const r = radius * (1 + (tip - 1) * (i / steps) ** 1.45)
      const p = path[i]
        .clone()
        .addScaledVector(normals[i], r * cos(a))
        .addScaledVector(binormals[i], r * sin(a) * flat)
      return [p.x, p.y, p.z, 0.86 + 0.14 * cos(2 * a)]
    })
  }
  build(node: T.Object3D, material: T.Material) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, material)
    mesh.castShadow = mesh.receiveShadow = true
    node.add(mesh)
    return geo
  }
}

function makeHead(node: T.Group, future: boolean, mat: T.Material) {
  const p = new Part()
  const f = future ? 0.94 : 1
  p.shape(skin, [
    [-0.116, 0.01, 0.01, 0.076, 0, 0.61],
    [-0.105, 0.036 * f, 0.052, 0.042, 0, 0.93],
    [-0.074, 0.066 * f, 0.082, 0.016, 0, 1.08],
    [-0.041, 0.081 * f, 0.09, 0.01, 0, 1.12],
    [-0.019, 0.086 * f, 0.09, 0.009, 0, 0.85],
    [0.006, 0.087 * f, 0.094, 0.008],
    [0.028, 0.086 * f, 0.093, 0.008, 0, 0.9],
    [0.091, 0.076, 0.082],
    [0.126, 0.002, 0.009],
  ])
  p.shape(
    '#e29c73',
    [
      [-0.055, 0.014, 0.005, 0.095],
      [-0.049, 0.015, 0.012, 0.1],
      [-0.035, 0.009, 0.012, 0.1],
      [0.008, 0.006, 0.003, 0.096],
    ],
    0,
    8,
  )
  p.cord('#9a4d43', 0.003, [
    [-0.021, -0.071, 0.093],
    [0, -0.072, 0.099],
    [0.02, -0.07, 0.093],
  ])
  for (const s of [-1, 1]) {
    p.oval('#e8a27d', [s * 0.083 * f, -0.027, 0], [0.014, 0.025, 0.017])
    p.oval('#fff8e8', [s * 0.036, -0.021, 0.091], [0.019, 0.007, 0.005])
    p.oval(future ? '#a8542f' : '#674434', [s * 0.035, -0.021, 0.096], [0.007, 0.008, 0.003])
    p.oval(ink, [s * 0.035, -0.02, 0.099], [0.005, 0.006, 0.002])
    p.oval('#ffedd5', [s * 0.035 + 0.003, -0.018, 0.101], [0.002, 0.002, 0.001])
    p.cord(
      hair,
      0.004,
      [
        [s * 0.014, -0.004, 0.101],
        [s * 0.043, 0.006, 0.093],
        [s * 0.064, 0.003, 0.075],
      ],
      0.3,
    )
    p.cord(
      ink,
      0.003,
      [
        [s * 0.016, -0.021, 0.098],
        [s * 0.038, -0.014, 0.098],
        [s * 0.061, -0.01, 0.081],
      ],
      0.25,
    )
  }
  // Sculpt the hairline under an asymmetrical fringe, longer at the nape.
  p.grid(12, 24, true, hair, (i, j) => {
    const a = (tau * j) / 24
    const t = 1 - i / 11
    const pitch = t * (1.82 - 0.53 * cos(a) + (future ? 0.46 * Math.max(0, 0.65 - cos(a)) : 0))
    return [
      0.103 * sin(a) * sin(pitch),
      0.006 + 0.145 * cos(pitch),
      -0.008 + 0.119 * cos(a) * sin(pitch),
      0.78 + 0.17 * cos(a * 8),
    ]
  })
  for (let j = 0; j < 21; j++) {
    const a = (tau * j) / 21
    const front = cos(a) > 0.55
    const c = j % 4 === 1 ? sheen : j % 3 === 2 ? '#302225' : ink
    if (future) {
      // Overlapping broad locks sweep from a side part towards a blunt nape.
      // A shared highlight band makes the dark crown read at game scale.
      const fringe = front ? 0.014 + 0.019 * sin(a) : -0.088 + 0.022 * cos(4 * a)
      const accent = j === 19 || j === 10
      p.grid(9, 5, false, accent ? red : j % 4 === 1 ? '#332b38' : '#201f2c', (i, k) => {
        const t = i / 8
        const u = k / 2 - 1
        const theta = a + 0.26 * (1 - t) - 0.17 * t + u * (0.235 - 0.2 * t ** 5)
        const r = sin(t * 1.88) * (1.04 - 0.085 * u * u) + 0.095 * t ** 6
        const crown = 0.158 * cos(t * 1.35)
        const gleam = Math.exp(-((t - 0.53 - 0.06 * sin(a * 3)) ** 2) * 80)
        return [
          0.021 * (1 - t) + 0.114 * r * sin(theta),
          crown + (fringe - 0.034) * t ** 2 - 0.009 * u * u * (1 - t),
          -0.01 + 0.13 * r * cos(theta) - (front ? 0 : 0.019 * t ** 4),
          (0.88 + 0.42 * gleam - 0.27 * u * u) * (1 - 0.39 * t ** 4),
        ]
      })
    } else {
      p.cord(
        c,
        0.014,
        [
          [0.088 * sin(a), 0.006 + 0.047 * cos(a), 0.102 * cos(a) - 0.008],
          [0.093 * sin(a), 0.071, 0.111 * cos(a) - 0.02],
          [0.055 * sin(a), 0.115, 0.063 * cos(a) - 0.061],
          [0, 0.124, -0.106],
        ],
        0.16,
        0.71,
      )
    }
  }
  if (future) {
    for (const s of [-1, 1]) {
      p.cord(
        s === -1 ? '#c22f26' : '#242030',
        0.014,
        [
          [0.015, 0.144, 0.029],
          [s * 0.061, 0.084, 0.1],
          [s * 0.083, 0.016, 0.093],
          [s * 0.097, -0.084, 0.06],
        ],
        0.07,
      )
      p.oval(black, [s * 0.113, -0.009, -0.007], [0.025, 0.04, 0.043])
      p.oval(brass, [s * 0.13, -0.009, -0.007], [0.011, 0.028, 0.029])
      p.oval(ink, [s * 0.138, -0.009, -0.007], [0.007, 0.021, 0.022])
      p.oval(cyan, [s * 0.144, -0.009, -0.007], [0.004, 0.01, 0.011])
      for (const z of [0, 0.021])
        p.cord(
          z ? red : '#c6d7e4',
          z ? 0.012 : 0.008,
          [
            [s * 0.13, -0.012 + z, -0.031],
            [s * 0.132, 0.006 + z, -0.077],
            [s * 0.112, 0.035 + z, -0.13],
          ],
          0.18,
        )
    }
  } else {
    for (const s of [-1, 1]) {
      p.cord(
        hair,
        0.019,
        [
          [0, 0.118, 0.056],
          [s * 0.072, 0.064, 0.087],
          [s * 0.08, -0.013, 0.078],
          [s * 0.093, -0.084, 0.053],
        ],
        0.035,
      )
      p.cord(
        ink,
        0.006,
        [
          [s * 0.013, 0.094, 0.068],
          [s * 0.064, 0.029, 0.097],
          [s * 0.074, -0.044, 0.11],
        ],
        0.025,
      )
    }
    p.oval(hair, [0, 0.118, -0.093], [0.06, 0.06, 0.063])
    p.cord(
      brass,
      0.036,
      [
        [0, 0.12, -0.1],
        [0, 0.143, -0.13],
      ],
      0.95,
    )
  }
  p.build(node, mat)
  if (future) return
  const pony = joint(node, 0, 0.141, -0.122)
  pony.name = 'Ponytail'
  const tail = new Part()
  for (let i = 0; i < 13; i++) {
    const k = i / 12 - 0.5
    const offset = sin(i * 2) * 0.04
    tail.cord(
      i % 4 === 1 ? sheen : i % 2 === 0 ? ink : hair,
      0.026,
      [
        [0, 0, 0],
        [k * 0.095, 0.046 + offset * 0.65, -0.088],
        [k * 0.124, -0.017 + offset, -0.178],
        [k * 0.075, -0.155 + offset, -0.255],
        [k * 0.162 + 0.045, -0.254 + cos(i * 4) * 0.066, -0.382 + offset],
      ],
      0.015,
      0.88,
    )
  }
  tail.build(pony, mat)
  return pony
}

function makeTorso(node: T.Group, future: boolean, mat: T.Material) {
  const p = new Part()
  p.shape(skin, [
    [0.47, 0.076, 0.07],
    [0.568, 0.058, 0.057],
    [0.66, 0.059, 0.055],
  ])
  if (future) {
    p.shape('#2c3349', [
      [-0.063, 0.038, 0.05],
      [-0.028, 0.132, 0.093, -0.004],
      [0.024, 0.155, 0.12, -0.003],
      [0.078, 0.143, 0.106],
    ])
    p.shape(black, [
      [0.052, 0.132, 0.102],
      [0.16, 0.109, 0.082],
      [0.3, 0.128, 0.105],
      [0.415, 0.145, 0.097],
      [0.498, 0.064, 0.066],
    ])
    p.shape(
      navy,
      [
        [0.14, 0.138, 0.108, 0, 0, 0.5],
        [0.156, 0.144, 0.114, 0, 0, 0.85],
        [0.19, 0.145, 0.113, 0, 0, 0.55],
        [0.204, 0.169, 0.126, -0.004, 0, 0.83],
        [0.222, 0.171, 0.128, -0.004, 0, 1.19],
        [0.243, 0.157, 0.119, -0.004, 0, 0.69],
        [0.264, 0.166, 0.127],
        [0.314, 0.168, 0.141, 0.011],
        [0.376, 0.181, 0.139, 0.008],
        [0.436, 0.17, 0.108],
        [0.472, 0.163, 0.077],
        [0.497, 0.065, 0.069],
      ],
      0.046,
      28,
    )
    p.shape(red, [
      [0.379, 0.183, 0.132, 0, 0, 0.61],
      [0.39, 0.197, 0.148, 0.004],
      [0.447, 0.213, 0.121, 0, 0, 1.18],
      [0.478, 0.188, 0.103],
      [0.509, 0.111, 0.087, 0, 0, 0.63],
      [0.512, 0.08, 0.074, 0, 0, 0.41],
    ])
    p.shape('#101422', [
      [0.455, 0.127, 0.119],
      [0.492, 0.136, 0.123],
      [0.516, 0.128, 0.12],
      [0.542, 0.114, 0.107],
      [0.545, 0.071, 0.076],
    ])
    // The standing collar rises at the back and frames the face at the front.
    p.grid(6, 28, true, red, (i, j) => {
      const a = (j * tau) / 28
      const h = [0, 0.014, 0.063, 0.076, 0.077, 0.031][i]
      const r = [0.122, 0.136, 0.148, 0.147, 0.128, 0.109][i]
      return [r * sin(a), 0.506 + h * (1 - 0.47 * cos(a)), r * cos(a), [0.39, 0.73, 1, 1.29, 0.78, 0.26][i]]
    })
    for (const s of [-1, 1]) {
      // Split wing panels span the yoke. Their tips point back to the
      // narrow light inset into the spine of the courier's harness.
      for (const strip of [0, 1]) {
        p.grid(3, 6, false, strip === 0 ? '#e7eae4' : '#75bdcd', (i, j) => {
          const t = j / 5
          const x = 0.017 + (0.145 - strip * 0.04) * t
          const y = 0.332 + 0.088 * t - strip * 0.046 + (i - 1) * (0.018 - 0.014 * t)
          const z = -0.157 + 0.063 * (x / 0.162) ** 2 + strip * 0.004
          return [s * x, y, z, i === 0 ? 0.58 : 1.12]
        })
      }
      p.cord('#e5a052', 0.006, [
        [s * 0.166, 0.439, 0.079],
        [s * 0.079, 0.405, 0.143],
        [s * 0.023, 0.391, 0.155],
      ])
      p.cord(
        black,
        0.014,
        [
          [s * 0.154, 0.445, 0.084],
          [s * 0.151, 0.493, 0],
          [s * 0.145, 0.453, -0.087],
          [s * 0.125, 0.399, -0.108],
          [s * 0.099, 0.311, -0.108],
          [s * 0.096, 0.209, -0.112],
        ],
        0.75,
        0.56,
      )
      p.cord('#617186', 0.005, [
        [s * 0.096, 0.325, 0.141],
        [s * 0.134, 0.29, 0.084],
        [s * 0.146, 0.248, 0.058],
      ])
      p.oval(brass, [s * 0.089, 0.154, 0.088], [0.006, 0.014, 0.007])
    }
    p.shape(
      '#141927',
      [
        [0.202, 0.017, 0.014, -0.118],
        [0.247, 0.041, 0.024, -0.139],
        [0.324, 0.052, 0.031, -0.141],
        [0.369, 0.039, 0.024, -0.145],
        [0.384, 0.027, 0.019, -0.135],
      ],
      0,
      8,
    )
    p.shape(
      cyan,
      [
        [0.236, 0.002, 0.004, -0.162],
        [0.319, 0.021, 0.012, -0.17],
        [0.353, 0.014, 0.008, -0.169],
        [0.355, 0, 0, -0.168],
      ],
      0,
      6,
    )
    p.oval(steel, [0, 0.545, -0.136], [0.063, 0.024, 0.011])
    p.oval(cyan, [0, 0.544, -0.148], [0.045, 0.009, 0.005])
    p.cord(ink, 0.012, [
      [0, 0.157, 0.1],
      [0, 0.261, 0.132],
      [0, 0.357, 0.16],
      [0, 0.392, 0.154],
      [0, 0.445, 0.128],
      [0, 0.484, 0.125],
      [0, 0.55, 0.147],
    ])
    p.cord(brass, 0.004, [
      [0, 0.156, 0.11],
      [0, 0.261, 0.144],
      [0, 0.357, 0.172],
      [0, 0.392, 0.166],
      [0, 0.445, 0.14],
      [0, 0.484, 0.137],
      [0, 0.55, 0.159],
    ])
    p.cord(
      red,
      0.015,
      [
        [0.114, 0.11, -0.05],
        [0.159, 0.05, -0.061],
        [0.17, -0.121, -0.099],
      ],
      0.8,
      0.4,
    )
  } else {
    p.shape(
      robe,
      [
        [0.016, 0.168, 0.104],
        [0.104, 0.143, 0.102],
        [0.153, 0.135, 0.093, 0, 0, 0.61],
        [0.17, 0.155, 0.11, 0, 0, 0.98],
        [0.185, 0.149, 0.109, 0, 0, 0.72],
        [0.197, 0.158, 0.117],
        [0.222, 0.145, 0.099, 0, 0, 0.65],
        [0.254, 0.158, 0.111],
        [0.279, 0.155, 0.105, 0, 0, 0.78],
        [0.323, 0.178, 0.116, 0, 0, 1.12],
        [0.385, 0.191, 0.128],
        [0.439, 0.212, 0.11],
        [0.47, 0.194, 0.087],
        [0.495, 0.08, 0.07],
      ],
      0.055,
      32,
    )
    p.cord(
      jade,
      0.018,
      [
        [0.064, 0.482, 0.062],
        [-0.055, 0.367, 0.12],
        [-0.149, 0.285, 0.064],
      ],
      1,
      0.67,
    )
    p.cord(
      white,
      0.016,
      [
        [-0.08, 0.488, 0.06],
        [0.031, 0.372, 0.124],
        [0.13, 0.28, 0.076],
      ],
      1,
      0.66,
    )
    p.cord(jade, 0.019, [
      [-0.098, 0.491, 0.06],
      [0.015, 0.354, 0.127],
      [0.112, 0.252, 0.08],
    ])
    p.cord(
      leather,
      0.016,
      [
        [-0.161, 0.26, 0.012],
        [-0.152, 0.28, -0.073],
        [-0.076, 0.315, -0.117],
        [0.037, 0.371, -0.131],
        [0.136, 0.427, -0.089],
        [0.166, 0.468, 0.023],
      ],
      1,
      0.7,
    )
    p.cord('#a67649', 0.004, [
      [-0.15, 0.268, -0.075],
      [-0.076, 0.303, -0.121],
      [0.038, 0.358, -0.133],
      [0.138, 0.416, -0.093],
    ])
    p.oval(brass, [-0.073, 0.315, -0.13], [0.019, 0.022, 0.006])
    p.oval(leather, [-0.073, 0.315, -0.137], [0.011, 0.013, 0.005])
    // Soft wrap hangs below the knot in front and rides up at the nape.
    p.grid(6, 36, true, '#ecdbbe', (i, j) => {
      const a = (j * tau) / 36
      const r = [0.109, 0.165, 0.154, 0.146, 0.141, 0.085][i]
      const height = [0.475, 0.487, 0.501, 0.527, 0.546, 0.553][i]
      const crease = 0.008 * sin(5 * a + i * 0.41)
      return [
        sin(a) * r,
        height - 0.039 * cos(a) + 0.023 * sin(a) + crease,
        cos(a) * r,
        [0.66, 1.02, 0.61, 1.09, 1.23, 0.74][i],
      ]
    })
    p.shape(
      '#d6bfa4',
      [
        [0.43, 0.122, 0.146],
        [0.468, 0.151, 0.139],
        [0.51, 0.142, 0.126],
        [0.538, 0.108, 0.099],
        [0.543, 0.067, 0.062],
      ],
      0.046,
      24,
    )
    p.cord(white, 0.032, [
      [0.111, 0.511, -0.076],
      [0.126, 0.477, 0.042],
      [0.054, 0.451, 0.128],
      [-0.048, 0.459, 0.13],
      [-0.137, 0.524, 0.027],
      [-0.077, 0.531, -0.094],
    ])
  }
  const belt = future ? black : leather
  // A small back pouch sits above the hip, clear of the elbows.
  const pack = future ? '#343d53' : '#654130'
  const side = future ? 1 : -1
  p.shape(
    pack,
    [
      [0.018, 0.038, 0.02, -0.114, side * 0.083, 0.53],
      [0.029, 0.053, 0.032, -0.114, side * 0.083],
      [0.1, 0.053, 0.033, -0.115, side * 0.083, 0.73],
      [0.104, 0.057, 0.041, -0.116, side * 0.083],
      [0.143, 0.056, 0.04, -0.116, side * 0.083, 1.23],
      [0.15, 0.036, 0.026, -0.116, side * 0.083],
      [0.152, 0, 0, -0.116, side * 0.083],
    ],
    0,
    10,
  )
  p.oval(brass, [side * 0.083, 0.111, -0.153], [0.009, 0.009, 0.007])
  p.shape(belt, [
    [0.057, 0.162, 0.121],
    [0.065, 0.167, 0.124],
    [0.102, 0.15, 0.113],
    [0.132, 0.147, 0.112],
    [0.142, 0.14, 0.108],
  ])
  p.cord(
    future ? '#3c4b61' : '#614235',
    0.015,
    [
      [-0.159, 0.071, 0],
      [-0.129, 0.086, -0.081],
      [0, 0.091, -0.113],
      [0.117, 0.111, -0.077],
      [0.151, 0.117, 0.012],
    ],
    1,
    0.54,
  )
  for (const s of [-1, 1]) {
    p.oval(belt, [s * 0.101, 0.091, -0.1], [0.025, 0.043, 0.012])
    p.oval(brass, [s * 0.101, 0.1, -0.114], [0.009, 0.009, 0.005])
  }
  p.cord(
    future ? '#414d60' : '#694332',
    0.02,
    [
      [-0.151, 0.132, 0.004],
      [-0.092, 0.118, 0.102],
      [0.081, 0.086, 0.11],
      [0.158, 0.053, 0.021],
    ],
    1,
    0.55,
  )
  p.oval(brass, [0.04, 0.099, future ? 0.129 : 0.117], [0.036, 0.023, 0.008])
  p.oval(belt, [0.04, 0.099, future ? 0.135 : 0.123], [0.023, 0.014, 0.006])
  if (!future) {
    p.cord('#af250f', 0.007, [
      [-0.057, 0.118, 0.121],
      [-0.058, 0.034, 0.136],
    ])
    p.cord(
      '#a0e0bb',
      0.01,
      Array.from(
        { length: 12 },
        (_, i): V => [-0.059 + 0.027 * cos(i * 0.536), 0.01 + 0.027 * sin(i * 0.536), 0.137],
      ),
    )
  }
  p.build(node, mat)
}

// The steel throat and scabbard follow the pelvis. The handle and guard
// travel with the sword when it is drawn.
function makeScabbard(hips: T.Object3D, mat: T.Material) {
  const p = new Part()
  const sword = (t: number): V => [0.183 + t * 0.098, 0.098 - t * 0.5, 0.094 - t * 0.838]
  for (const [a, b, r, c] of [
    [-0.016, 0.018, 0.042, brass],
    [0.018, 0.785, 0.03, '#202332'],
    [0.042, 0.063, 0.032, brass],
    [0.192, 0.209, 0.031, brass],
    [0.713, 0.737, 0.03, brass],
    [0.777, 0.832, 0.028, brass],
  ] as const) {
    p.cord(c, r, [sword(a), sword(b)], 0.92, 0.78)
  }
  p.oval(brass, sword(0.827), [0.023, 0.024, 0.023])
  p.build(hips, mat)
}

function makeArm(parent: T.Group, s: number, future: boolean, mat: T.Material, glow: T.Material) {
  const arm = joint(parent, s * (future ? 0.192 : 0.206), 0.423, 0)
  const fore = joint(arm, 0, -0.286, 0)
  const p = new Part()
  if (future) {
    p.shape(
      navy,
      [
        [-0.255, 0.045, 0.05, 0, 0, 0.55],
        [-0.221, 0.059, 0.067],
        [-0.196, 0.062, 0.069],
        [-0.179, 0.076, 0.081, 0, 0, 0.76],
        [-0.155, 0.079, 0.084],
        [-0.146, 0.073, 0.079, 0, 0, 0.68],
        [-0.112, 0.082, 0.091],
        [-0.087, 0.077, 0.088],
        [-0.052, 0.071, 0.082],
        [-0.03, 0.053, 0.063],
      ],
      0.052,
    )
    p.shape(red, [
      [-0.102, 0.081, 0.097, 0, 0, 0.56],
      [-0.081, 0.086, 0.103],
      [-0.031, 0.083, 0.101],
      [0.015, 0.079, 0.093, 0, -0.009 * s, 1.13],
      [0.052, 0.061, 0.065, 0, -0.021 * s],
      [0.063, 0, 0, 0, -0.031 * s],
    ])
    p.oval(black, [s * 0.082, -0.07, 0], [0.009, 0.029, 0.046])
    for (const z of [-0.015, 0.003, 0.021]) {
      p.cord('#e5c195', 0.004, [
        [s * 0.09, -0.082, z - 0.01],
        [s * 0.09, -0.055, z],
      ])
    }
    p.shape(black, [
      [-0.313, 0.035, 0.041],
      [-0.288, 0.047, 0.052],
      [-0.196, 0.056, 0.063],
    ])
    p.shape('#b3c6d1', [
      [-0.211, 0.066, 0.075],
      [-0.195, 0.072, 0.079, 0, 0, 1.05],
      [-0.185, 0.072, 0.08, 0, 0, 0.65],
    ])
    p.oval(black, [0, -0.286, 0], [0.056, 0.056, 0.059])
    p.oval('#94a2b2', [s * 0.049, -0.286, 0], [0.012, 0.042, 0.042])
    p.oval(black, [s * 0.06, -0.286, 0], [0.006, 0.033, 0.033])
    p.oval(brass, [s * 0.066, -0.286, 0], [0.004, 0.016, 0.016])
  } else {
    p.shape(skin, [
      [-0.316, 0.041, 0.041],
      [-0.25, 0.051, 0.049],
      [-0.163, 0.053, 0.053],
    ])
    p.shape(
      robe,
      [
        [-0.188, 0.097, 0.109, 0, 0, 0.83],
        [-0.155, 0.096, 0.106],
        [-0.125, 0.088, 0.096, 0, 0, 0.73],
        [-0.106, 0.09, 0.101],
        [-0.089, 0.082, 0.094, 0, 0, 0.83],
        [-0.03, 0.079, 0.093, 0, 0, 1.07],
        [0.016, 0.071, 0.083, 0, -s * 0.008],
        [0.045, 0.059, 0.069, 0, -s * 0.027, 1.19],
        [0.069, 0.006, 0.009, 0, -s * 0.058],
      ],
      0.081,
      24,
    )
    p.shape(
      '#c3b59f',
      [
        [-0.215, 0.066, 0.077],
        [-0.207, 0.091, 0.091],
        [-0.183, 0.097, 0.104],
        [-0.164, 0.089, 0.089],
      ],
      0.067,
    )
    p.shape(
      jade,
      [
        [-0.184, 0.1, 0.115],
        [-0.168, 0.098, 0.112],
      ],
      0.055,
    )
    p.shape(
      '#b7a270',
      [
        [-0.156, 0.099, 0.108],
        [-0.151, 0.099, 0.109],
      ],
      0.07,
      24,
    )
    // Piping and stitched decorative motif on the outer sleeve.
    p.cord(
      '#789f90',
      0.004,
      [
        [s * 0.09, -0.114, -0.01],
        [s * 0.077, -0.078, -0.052],
        [s * 0.084, -0.051, -0.021],
        [s * 0.081, -0.034, -0.052],
        [s * 0.064, 0.014, -0.026],
      ],
      0.35,
    )
  }
  p.build(arm, mat)
  const h = new Part()
  h.shape(future ? black : skin, [
    [-0.259, 0.029, 0.029],
    [-0.123, 0.041, 0.044],
    [-0.073, 0.048, 0.052],
    [-0.025, 0.045, 0.048],
    [0.02, 0.044, 0.048],
    [0.041, 0, 0],
  ])
  h.shape(future ? steel : leather, [
    [-0.259, 0.033, 0.035],
    [-0.225, 0.037, 0.043],
    [-0.119, 0.05, 0.055],
    [-0.08, 0.054, 0.062],
    [-0.057, 0.046, 0.053],
  ])
  for (const t of [0.23, 0.19, 0.117, 0.084]) {
    const r = 0.06 - 0.098 * t
    h.shape(future ? ink : '#765136', [
      [-t, r, r + 0.005],
      [-t + 0.012, r + 0.001, r + 0.009],
    ])
  }
  if (future) {
    h.shape(
      '#242c41',
      [
        [-0.227, 0.008, 0.009, 0, s * 0.036],
        [-0.171, 0.019, 0.039, 0, s * 0.04],
        [-0.128, 0.023, 0.06, 0, s * 0.042],
        [-0.082, 0.023, 0.06, 0, s * 0.042, 1.24],
        [-0.052, 0.014, 0.044, 0, s * 0.04, 0.56],
      ],
      0,
      8,
    )
    h.shape(red, [
      [-0.247, 0.039, 0.041],
      [-0.23, 0.043, 0.047],
      [-0.226, 0.04, 0.043, 0, 0, 0.72],
    ])
    for (const z of [-1, 1]) {
      h.cord('#b0b3bb', 0.008, [
        [s * 0.025, -0.239, z * 0.039],
        [s * 0.049, -0.162, z * 0.048],
        [s * 0.045, -0.082, z * 0.052],
      ])
    }
    const lights = new Part()
    lights.cord(
      cyan,
      0.006,
      Array.from({ length: 12 }, (_, i): V => [s * 0.066, -0.112 + 0.037 * cos(i * 0.48), 0.037 * sin(i * 0.48)]),
    )
    lights.cord(cyan, 0.004, [
      [s * 0.064, -0.155, 0],
      [s * 0.047, -0.212, 0],
    ])
    lights.build(fore, glow)
  } else
    h.shape(brass, [
      [-0.237, 0.038, 0.041],
      [-0.23, 0.039, 0.042],
    ])
  h.oval(future ? black : skin, [0, -0.298, 0.009], [future ? 0.038 : 0.032, 0.063, 0.044])
  h.oval(future ? black : skin, [-s * 0.019, -0.3, 0.042], [0.02, 0.032, 0.018])
  if (future) {
    // A loose running fist, with curled fingertips and a folded thumb.
    for (let i = 0; i < 4; i++) {
      const z = 0.039 - i * 0.022
      const y = -0.35 + i * 0.004
      h.cord(
        '#556174',
        0.012,
        [
          [s * 0.028, -0.303, z],
          [s * 0.03, y, z],
          [-s * 0.006, y - 0.012, z],
          [-s * 0.035, y + 0.013, z],
        ],
        0.84,
      )
    }
    h.cord(
      '#273043',
      0.016,
      [
        [-s * 0.016, -0.283, 0.045],
        [-s * 0.043, -0.306, 0.039],
        [-s * 0.039, -0.329, 0.006],
      ],
      0.76,
    )
  } else if (s < 0) {
    // Curl the sword hand around the grip socket, with the thumb
    // opposing the fingertips on the inside of the palm.
    for (let i = 0; i < 4; i++) {
      const z = 0.04 - i * 0.022
      const y = -0.356 + i * 0.003
      h.cord(
        skin,
        0.011,
        [
          [-0.025, -0.309, z],
          [-0.019, y + 0.004, z],
          [0.008, y - 0.005, z],
          [0.032, y + 0.008, z],
          [0.037, -0.323, z],
        ],
        0.88,
      )
    }
    h.cord(
      skin,
      0.015,
      [
        [0.019, -0.285, 0.043],
        [0.038, -0.313, 0.047],
        [0.042, -0.326, 0.018],
      ],
      0.77,
    )
  } else
    for (let i = 0; i < 4; i++)
      h.cord(
        skin,
        0.01,
        [
          [s * 0.018, -0.312, 0.035 - i * 0.02],
          [s * 0.009, -0.356, 0.031 - i * 0.02],
          [-s * 0.012, -0.381 + i * 0.006, 0.025 - i * 0.02],
        ],
        0.87,
      )
  h.build(fore, mat)
  return { arm, fore }
}

function makeLeg(parent: T.Group, s: number, future: boolean, mat: T.Material) {
  const thigh = joint(parent, s * 0.088, 0, 0)
  const shin = joint(thigh, 0, -0.441, 0)
  const foot = joint(shin, 0, -0.441, 0)
  const p = new Part()
  if (future) {
    p.shape(
      '#2c3349',
      [
        [-0.477, 0.041, 0.046],
        [-0.445, 0.066, 0.066],
        [-0.394, 0.064, 0.063],
        [-0.362, 0.071, 0.078],
        [-0.318, 0.077, 0.088],
        [-0.268, 0.083, 0.093],
        [-0.189, 0.09, 0.1],
        [-0.119, 0.093, 0.106, -0.004],
        [-0.052, 0.092, 0.105, -0.008],
        [0.007, 0.083, 0.096, -0.005],
        [0.048, 0.064, 0.074],
        [0.077, 0, 0],
      ],
      0.034,
    )
  } else
    p.shape(
      navy,
      [
        [-0.484, 0.046, 0.053],
        [-0.449, 0.074, 0.083],
        [-0.41, 0.078, 0.076],
        [-0.386, 0.07, 0.08],
        [-0.343, 0.087, 0.1],
        [-0.263, 0.084, 0.093],
        [-0.189, 0.085, 0.096],
        [-0.127, 0.08, 0.092],
        [0, 0.073, 0.081],
        [0.075, 0.06, 0.066],
        [0.087, 0, 0],
      ],
      0.069,
    )
  if (future) {
    p.shape(black, [
      [-0.293, 0.09, 0.108],
      [-0.249, 0.092, 0.109],
    ])
    p.shape(
      black,
      [
        [-0.252, 0.018, 0.054, -0.004, s * 0.089],
        [-0.238, 0.032, 0.074, 0, s * 0.089],
        [-0.155, 0.033, 0.079, 0, s * 0.089],
        [-0.148, 0.026, 0.069, 0, s * 0.089],
        [-0.14, 0.039, 0.08, 0, s * 0.09, 1.48],
        [-0.102, 0.036, 0.078, 0, s * 0.09],
        [-0.094, 0.016, 0.066, 0, s * 0.09],
      ],
      0,
      8,
    )
    p.cord(red, 0.009, [
      [s * 0.129, -0.13, -0.008],
      [s * 0.126, -0.184, -0.008],
    ])
    p.shape(
      '#454f66',
      [
        [-0.481, 0.037, 0.016, 0.065, 0, 0.54],
        [-0.45, 0.066, 0.027, 0.066],
        [-0.416, 0.067, 0.03, 0.065, 0, 1.15],
        [-0.383, 0.053, 0.019, 0.061],
        [-0.371, 0, 0, 0.056],
      ],
      0,
      8,
    )
  }
  p.build(thigh, mat)
  const sh = new Part()
  if (future) {
    sh.shape(
      '#30384f',
      [
        [-0.41, 0.046, 0.048],
        [-0.307, 0.046, 0.055, -0.005],
        [-0.213, 0.054, 0.066, -0.012],
        [-0.154, 0.063, 0.073, -0.013],
        [-0.105, 0.067, 0.079, -0.012],
        [-0.059, 0.066, 0.068, -0.004],
        [-0.013, 0.064, 0.064],
        [0.034, 0.055, 0.052],
      ],
      0.041,
    )
    sh.shape(black, [
      [-0.431, 0.049, 0.052],
      [-0.372, 0.053, 0.062],
      [-0.312, 0.054, 0.064, -0.004],
      [-0.306, 0.057, 0.068, -0.004],
      [-0.283, 0.058, 0.069, -0.004],
      [-0.279, 0.049, 0.055, -0.004],
    ])
    sh.cord(
      '#83cace',
      0.006,
      [
        [s * 0.05, -0.095, -0.069],
        [s * 0.038, -0.151, -0.073],
        [s * 0.024, -0.234, -0.073],
      ],
      0.22,
    )
  } else
    sh.shape(
      navy,
      [
        [-0.399, 0.047, 0.046],
        [-0.281, 0.055, 0.059, -0.006],
        [-0.18, 0.065, 0.064, -0.009],
        [-0.143, 0.065, 0.067],
        [-0.109, 0.077, 0.078],
        [-0.063, 0.074, 0.074],
        [-0.018, 0.071, 0.076],
        [0.044, 0.059, 0.063],
      ],
      0.088,
    )
  const boot = future ? black : '#36211e'
  if (!future)
    sh.shape(boot, [
      [-0.477, 0.053, 0.06],
      [-0.418, 0.058, 0.071],
      [-0.394, 0.064, 0.072],
      [-0.37, 0.054, 0.065],
      [-0.322, 0.065, 0.07],
      [-0.302, 0.068, 0.07],
      [-0.271, 0.058, 0.066],
    ])
  if (!future)
    sh.shape(
      boot,
      [
        [-0.342, 0.063, 0.075],
        [-0.248, 0.062, 0.079, -0.008],
        [-0.171, 0.076, 0.089, -0.006],
        [-0.126, 0.076, 0.09],
        [-0.105, 0.087, 0.093],
        [-0.089, 0.082, 0.088],
      ],
      0.038,
    )
  if (!future)
    sh.shape('#67442b', [
      [-0.14, 0.079, 0.093],
      [-0.117, 0.092, 0.102],
      [-0.104, 0.092, 0.103],
    ])
  sh.build(shin, mat)
  const b = new Part()
  if (future) {
    // Keep the sole inside the gait solver's heel / toe contact profile.
    // Contour both the arch and toe box so the shoe rolls off the ground.
    b.shape('#202537', [
      [-0.093, 0.059, 0.134, 0.055],
      [-0.067, 0.069, 0.137, 0.054],
      [-0.048, 0.067, 0.13, 0.053, 0, 1.23],
      [-0.037, 0.062, 0.113, 0.038],
      [-0.009, 0.058, 0.09, 0.013],
      [0.019, 0.06, 0.083, 0.006],
      [0.043, 0.065, 0.077, 0.001],
      [0.065, 0.054, 0.062, 0],
    ])
    b.grid(5, 28, true, '#bdccd4', (i, j) => {
      const a = (tau * j) / 28
      const z = cos(a)
      const r = [0, 0.966, 1, 0.98, 0.875][i]
      const arch = 0.011 * (1 - z * z) ** 4
      const rocker = 0.006 * Math.max(z, 0) ** 6
      return [
        sin(a) * (0.077 + 0.008 * z) * r,
        [-0.097, -0.102, -0.084, -0.067, -0.058][i] + arch + rocker,
        0.055 + 0.139 * z * r,
        [0.17, 0.18, 0.72, 1.17, 0.98][i],
      ]
    })
    b.grid(4, 16, false, red, (i, j) => {
      const t = (j / 15 - 0.5) * 2
      const a = PI + t * 1.72
      return [
        sin(a) * 0.072,
        [-0.065, -0.052, -0.011, 0.003][i] - [0, 0.005, 0.023, 0.031][i] * t * t,
        -0.089 * cos(t * 1.72),
        [0.63, 1, 1.16, 0.8][i],
      ]
    })
    b.cord(cyan, 0.008, [
      [-0.037, -0.034, -0.078],
      [0, -0.03, -0.089],
      [0.037, -0.034, -0.078],
    ])
    b.cord(
      '#8493a9',
      0.014,
      [
        [s * 0.067, -0.045, 0.032],
        [s * 0.058, -0.014, 0.048],
        [s * 0.031, 0.005, 0.077],
      ],
      0.71,
    )
  } else {
    b.shape(boot, [
      [-0.09, 0.061, 0.141, 0.056, 0, 0.75],
      [-0.066, 0.063, 0.14, 0.057],
      [-0.048, 0.062, 0.137, 0.057, 0, 1.27],
      [-0.032, 0.058, 0.107, 0.03],
      [0.003, 0.051, 0.084, 0.008, 0, 0.62],
      [0.04, 0.052, 0.067, 0.001],
      [0.06, 0.049, 0.056],
    ])
    b.shape('#241918', [
      [-0.102, 0, 0, 0.056],
      [-0.1, 0.065, 0.14, 0.056, 0, 0.46],
      [-0.087, 0.066, 0.144, 0.056],
      [-0.078, 0.063, 0.14, 0.056, 0, 1.15],
    ])
  }
  for (let i = 0; i < 3; i++) {
    const y = -0.04 + i * 0.017,
      z = 0.118 - i * 0.017
    b.cord(future ? '#b7c2cc' : '#8c6742', 0.006, [
      [-0.042, y, z - 0.006],
      [0, y + 0.013, z + 0.015],
      [0.042, y, z - 0.006],
    ])
  }
  b.build(foot, mat)
  return { thigh, shin, foot }
}

// The open-front coat is one flexible shell. Both the piping and the curved
// seam are part of the same mesh, so the hem stays attached during strides.
function coat(
  parent: T.Object3D,
  mat: T.Material,
  legs: { thigh: T.Object3D; shin: T.Object3D; foot: T.Object3D }[],
) {
  const p = new Part()
  const rows = 27,
    cols = 45
  function panel(i: number, j: number): [number, number, number, number] {
    const t = 1 - i / (rows - 1),
      u = j / (cols - 1)
    const theta = (u - 0.5) * (tau - (t * t * 1.9 + 0.14)) + PI
    const pleat = cos(theta * 9 + t * 2.2) * 0.064 + sin(theta * 6 - t * 4) * 0.05
    const lower = (0.54 + 0.056 * cos(theta) + 0.021 * sin(theta * 4)) * t
    const rx = 0.152 + 0.116 * t + 0.03 * t * t
    const rz = 0.111 + 0.152 * t + 0.027 * t * t
    return [
      rx * sin(theta) * (1 + pleat),
      0.103 - lower,
      rz * cos(theta) * (1 + pleat) - 0.091 * t * t,
      0.86 + pleat * 1.8,
    ]
  }
  p.grid(rows, cols, false, robe, panel)
  for (const i of [1, 3]) {
    p.cord(
      i === 1 ? '#ceae72' : '#75a090',
      0.003,
      Array.from({ length: cols }, (_, j): V => {
        const [x, y, z] = panel(i, j)
        return [x, y, z]
      }),
    )
  }
  for (const j of [0, cols - 1]) {
    p.cord(
      '#d5b37c',
      0.004,
      Array.from({ length: rows }, (_, i): V => {
        const [x, y, z] = panel(i, j)
        return [x, y, z]
      }),
    )
  }
  const geometry = p.build(parent, mat)
  geometry.boundingSphere = new T.Sphere(v(0, -0.18, -0.06), 1.2)
  const pos = geometry.getAttribute('position') as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage)
  const base = pos.array.slice()
  const { clamp, smoothstep } = T.MathUtils
  // Use the actual leg poses in hip space, including the bent knee during
  // recovery. Soft clearance from each leg keeps the silk outside the boots.
  const limbs = legs.map(({ thigh, shin, foot }) => ({
    thigh,
    shin,
    foot,
    upper: v(),
    lower: v(),
    knee: v(),
    ankle: v(),
    angle: 0,
  }))
  const point = v(),
    gap = v()
  function clear(origin: T.Vector3, limb: T.Vector3, radius: number) {
    gap.subVectors(point, origin)
    gap.addScaledVector(limb, -clamp(gap.dot(limb) / limb.lengthSq(), 0, 1))
    const d2 = gap.lengthSq()
    if (d2 < radius * radius) point.addScaledVector(gap, radius / Math.sqrt(Math.max(1e-9, d2)) - 1)
  }
  return (
    time: number,
    phase: number,
    moving: number,
    wind: number,
    wx: number,
    wz: number,
    cloth: number,
    turn: number,
  ) => {
    const strength = wind / (1 + 0.2 * wind)
    for (const leg of limbs) {
      const { thigh, shin, foot, upper, lower, knee } = leg
      upper.copy(shin.position).applyQuaternion(thigh.quaternion)
      lower.copy(foot.position).applyQuaternion(shin.quaternion).applyQuaternion(thigh.quaternion)
      knee.addVectors(thigh.position, upper)
      leg.ankle.addVectors(knee, lower)
      leg.angle = Math.atan2(upper.z, -upper.y)
    }
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3],
        y = base[i * 3 + 1],
        z = base[i * 3 + 2]
      const t = clamp((0.055 - y) / 0.5, 0, 1)
      const side = clamp(x * 6, -1, 1)
      const air = t * t * (0.09 + 0.03 * sin(3 * time - 6 * t + side)) * strength
      const flare = t * t * moving
      // Both front edges rise with their own knee, while the back panel
      // trails smoothly across the centre seam and curls through turns.
      const front = smoothstep(z + 0.09 * t * t, -0.145 - 0.166 * t, 0.116 + 0.154 * t)
      const leg = limbs[x < 0 ? 0 : 1]
      const lift = smoothstep(t, 0.04, 0.47)
      const reach = clamp(leg.angle, 0, 1.45)
      const sweep = front * lift * reach * 0.61
      // As a planted foot steps out, carry the side panel around the knee
      // before projecting it off the leg. The hem must stay outside the knee
      // even with an oncoming gust.
      const outward = Math.max(0, Math.sign(x) * leg.upper.x)
      const split = Math.sign(x) * front * lift * (reach * 0.075 * (1 - t * t) + outward * t * 1.3)
      // Keep the windward panel on its own side of the thigh even under
      // a strong crosswind. Otherwise a gust can flip the collision normal.
      const cross = wx * air + flare * turn * 0.082
      const lateral = x * cross < 0 ? cross * (1 - 0.76 * smoothstep(z, -0.26, -0.026)) : cross
      const wave = cloth * sin(phase * 2 - 5 * t + side)
      point.set(
        x + lateral + flare * side * 0.036 + split,
        y * cos(sweep) + z * sin(sweep) + flare * (0.074 + 0.024 * wave) + air * 0.15,
        z * cos(sweep) - y * sin(sweep) + wz * air - flare * (1 - front) * (0.125 + 0.075 * cloth),
      )
      // A folded heel can cross the middle of the back panel in a dodge.
      // Pull a broad area behind either ankle before resolving the calves.
      if (z < -0.06) {
        for (const { ankle } of limbs) {
          const r2 = (point.x - ankle.x) ** 2 + (point.y - ankle.y) ** 2
          const bulge = clamp(point.z - ankle.z + 0.135 - 4 * r2, 0, 0.135)
          point.z -= bulge * smoothstep(-z, 0.06, 0.18) * smoothstep(ankle.y, -0.5, -0.29)
        }
      }
      if (y < 0.054) {
        // A hip turn can take the lead knee across the front opening.
        for (const limb of limbs) {
          clear(limb.thigh.position, limb.upper, 0.111)
          clear(limb.knee, limb.lower, 0.109)
        }
      }
      pos.setXYZ(i, point.x, point.y, point.z)
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
}

// Cloth and optical ribbon share exactly the same wind field and phase.
function scarf(parent: T.Object3D, future: boolean) {
  const rows = 33,
    cols = 6
  const p = new Part()
  p.grid(rows, cols, false, future ? '#87ffff' : white, (_, j) => [0, 0, 0, [1.75, 0.84, 1, 0.86, 0.98, 1.58][j]])
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.66,
    emissive: future ? '#44e6ef' : '#e49b40',
    emissiveIntensity: future ? 0.74 : 0.11,
    transparent: future,
    opacity: future ? 0.92 : 1,
  })
  const geometry = p.build(parent, material)
  geometry.boundingSphere = new T.Sphere(v(0, 0.5, 0), 2.2)
  const pos = geometry.getAttribute('position') as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage)
  const up = v(),
    inverse = new T.Quaternion()
  return (
    time: number,
    phase: number,
    moving: number,
    wind: number,
    wx: number,
    wz: number,
    cloth: number,
    run: number,
    turn: number,
  ) => {
    // Retract the courier's light trail as the shoulder rolls under.
    // Transform the ground plane into spine space, independent of heading.
    const hips = parent.parent!
    const tuck = future ? 1 - T.MathUtils.smoothstep(hips.position.y, 0.22, 0.8) : 0
    let origin = 0
    if (tuck > 0) {
      up.set(0, 1, 0).applyQuaternion(inverse.copy(hips.quaternion).invert())
      origin = hips.position.y + up.dot(parent.position)
      up.applyQuaternion(inverse.copy(parent.quaternion).invert())
    }
    // A gust from the back must carry the ribbon around the shoulder.
    const curl = Math.max(0, wz) * (1 - run)
    const away = (0.58 + 0.46 * Math.min(1.6, wind)) * (1 - 0.64 * run)
    const tailwind = Math.max(0, wz) * Math.min(1, moving)
    const back = wz - tailwind
    const cross = wx + tailwind * Math.tanh(wx * 4) * 0.36
    for (let i = 0; i < rows; i++) {
      const t = (i / (rows - 1)) * (1 - 0.66 * tuck),
        a = time * 3.7 - t * 7.8
      const wave = cloth * sin(a + moving * 0.7 * sin(phase)) * t ** 0.68
      const twist = 0.64 * sin(a - 0.7) + 0.25
      const lateral = 0.092 * wave + 0.06 * t
      const x = cross * away * t + lateral * wz + turn * 0.43 * t * t
      const y =
        (future ? 0.546 : 0.515) +
        t * (0.048 - 0.19 * t) +
        wave * 0.107 +
        moving * 0.045 * t * cos(phase * 2 - t * 8) * cloth -
        run * 0.18 * t
      const z = -0.146 + away * t * back - lateral * wx - (0.115 + 0.094 * wind * curl) * sin(t * PI)
      const r = 0.066 * (1 - 0.45 * t) * (1 + 0.09 * sin(a * 2))
      for (let j = 0; j < cols; j++) {
        const u = (2 * j) / (cols - 1) - 1
        const width = u * r
        const px = x + wz * (width * sin(twist) + 0.008 * (u * u - 1)) + curl * 0.315 * sin(PI * t)
        const py =
          y + width * cos(twist) - t * t * (1.4 - wind * 0.61) * 0.147 - t ** 9 * 0.07 * (u + sin(tau * u) * 0.34)
        const pz = z - wx * width * sin(twist) - (moving * 0.42 + run * 0.55) * t - curl * 0.13 * sin(t * PI)
        const lift = tuck > 0 ? Math.max(0, 0.008 - origin - up.x * px - up.y * py - up.z * pz) : 0
        pos.setXYZ(i * cols + j, px + lift * up.x, py + lift * up.y, pz + lift * up.z)
      }
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
}

export function heroMaterials(future: boolean) {
  const fabric = new T.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.73, side: T.DoubleSide })
  // Backscatter on the edge of dark clothing against the mist. Keep this
  // subtle, so the eye follows the scarf and not a solid outline.
  const edge = normalView.dot(positionViewDirection).abs().oneMinus().clamp().pow(3)
  const light = normalView.x.mul(-0.4).add(normalView.y.mul(0.37)).add(0.46).clamp()
  const thread = wave(positionLocal.y.mul(340).add(positionLocal.x.mul(140)))
    .mul(0.12)
    .add(0.71)
  fabric.emissiveNode = color(future ? '#79d5f4' : '#ffdda0')
    .mul(edge)
    .mul(light)
    .mul(0.45)
  fabric.roughnessNode = thread
  const glow = new T.MeshStandardMaterial({
    vertexColors: true,
    emissive: '#45ede1',
    emissiveIntensity: 0.9,
    side: T.DoubleSide,
  })
  return { fabric, glow }
}

export function createHero(future: boolean) {
  const root = new T.Group()
  root.name = future ? 'Courier' : 'Swordsman'
  const { fabric, glow } = heroMaterials(future)
  const hips = joint(root, 0, 0.95, 0)
  const chest = joint(hips, 0, 0, 0)
  const head = joint(chest, 0, 0.696, 0)
  const pony = makeHead(head, future, fabric)
  makeTorso(chest, future, fabric)
  const legs = [-1, 1].map((s) => makeLeg(hips, s, future, fabric))
  const arms = [-1, 1].map((s) => makeArm(chest, s, future, fabric, glow))
  if (!future) makeScabbard(hips, fabric)
  const joints = [hips, joint(chest, 0, 0.423, 0), head]
  for (let i = 0; i < 2; i++) {
    const { thigh, shin, foot } = legs[i]
    const { arm, fore } = arms[i]
    joints.push(thigh, shin, foot, arm, fore, joint(fore, 0, -0.31, 0))
  }
  return driveHero(root, future, joints, pony ?? null, fabric)
}

// The imported rig and the original grouped meshes share contact solving,
// transitions and cloth. Captured motion is sampled at the actual foot phase.
export function driveHero(
  root: T.Group,
  future: boolean,
  joints: T.Object3D[],
  pony: T.Object3D | null,
  fabric: T.Material,
  sample?: (phase: number, run: number) => T.Object3D[],
) {
  const hips = joints[0],
    head = joints[2],
    chest = head.parent!
  const legs = [3, 9].map((i) => ({ thigh: joints[i], shin: joints[i + 1], foot: joints[i + 2] }))
  const arms = [6, 12].map((i) => ({ arm: joints[i], fore: joints[i + 1] }))
  const hem = future ? null : coat(hips, fabric, legs)
  const ribbon = scarf(chest, future)
  const pole = new T.Quaternion()
  const axis = v()
  const mix = T.MathUtils.lerp
  const inverse = new T.Quaternion()
  const windDir = v()
  const ankleRotation = new T.Quaternion()
  const inverseHip = new T.Quaternion()
  const target = v()
  const footPose = new T.Euler(0, 0, 0, 'YXZ')
  // Combat overlays are additive. Always begin with the same neutral
  // joint offsets, even when the actor was hidden during a transition.
  const rest = [...joints, chest].map((joint) => ({ joint, position: joint.position.clone() }))
  function update(time: number, gait: Locomotion, wind: number, lab: LabSettings, pose?: () => void) {
    for (const { joint, position } of rest) {
      joint.position.copy(position)
      joint.quaternion.identity()
    }

    const { moving, phase, turn, brake, launch } = gait
    const run = gait.run * moving
    const slow = gait.slow * moving
    const walk = moving - run
    const idle = 1 - moving
    const clip = sample?.(phase / tau, gait.run)
    const weight = clip ? lab.capture * moving : 0
    const breath = sin(time * 2.58)
    // Shift the pelvis onto the planted leg, the shoulders counter-rotate.
    const support = phase + run * 1.08
    const sway = sin(support),
      swing = cos(support)
    const roll = cos(support * 2)
    const yaw = swing * (-0.105 * walk - 0.154 * run)
    const hipYaw = clip ? mix(yaw, clip[0].rotation.y * moving, weight * 0.75) : yaw
    const hipZ = gait.hipAdvance
    const hipX =
      mix(0.03 * sway * walk + 0.017 * sway * run, (clip?.[0].position.x ?? 0) * moving, weight * 0.7) -
      0.021 * idle
    // Rise through toe-off. The low point is just after landing,
    // ahead of the support leg, instead of lingering in a squat.
    const lift = -0.035 * walk * roll - 0.038 * run * cos(2 * phase - 1.2)
    let h = 0.96 * idle + 0.925 * walk + 0.952 * run + slow * 0.014 + lift - 0.007 * brake - 0.008 * launch
    hips.rotation.set(0, hipYaw, 0)
    hips.quaternion.normalize()
    // Limit extension against the actual heel and toe positions to keep
    // the knee soft and avoid the planted sole lifting on longer strides.
    for (const [i, f] of gait.feet.entries()) {
      const sx = legs[i].thigh.position.x
      const dx = f.x - hipX - cos(hipYaw) * sx,
        dz = f.z - hipZ + sin(hipYaw) * sx
      // Ease into the last few centimeters of extension. A hard cap
      // makes the knee snap straight for one frame just before toe-off.
      const limit = f.y + Math.sqrt(Math.max(0, 0.879 ** 2 - dx * dx - dz * dz))
      const softness = 0.057 * run * weight
      const overlap = Math.max(0, softness - Math.abs(h - limit))
      h = Math.min(h, limit) - (softness > 0 ? (overlap * overlap) / (4 * softness) : 0)
    }
    hips.position.set(hipX, h, hipZ)
    const lean =
      ((future ? 0.164 : 0.105) * walk -
        (future ? 0.11 : 0.06) * slow +
        (future ? 0.29 : 0.265) * run +
        0.16 * launch +
        0.04 * brake) *
      lab.lean
    chest.position.y = 0.004 * breath
    chest.rotation.set(
      0.014 + lean + 0.023 * run * sin(2 * support) + 0.009 * breath,
      -hipYaw + swing * (0.105 * walk + 0.185 * run) - 0.17 * idle + turn * 0.21,
      -0.027 * sway * moving - 0.046 * idle - 0.175 * turn,
      'YXZ',
    )
    head.position.y = 0.696 + (lab.head - 1) * lift * 0.66
    head.rotation.set(
      -0.057 - lean * 0.73 + lab.head * (0.018 * moving * sin(support * 2) - 0.017 * breath),
      0.24 * idle - (0.084 * walk + 0.148 * run) * swing + 0.063 * sin(time * 0.82) * idle + turn * 0.33,
      0.02 * sway * moving + 0.09 * turn,
      'YXZ',
    )
    if (clip) {
      // Keep lean, steering and the forward gaze responsive to the player.
      const spine = clip[15].rotation
      chest.rotation.y += weight * 0.72 * (spine.y + hipYaw - swing * (0.105 * walk + 0.185 * run))
      chest.rotation.z += weight * (spine.z + 0.027 * sway * moving)
      chest.rotation.x += weight * 0.65 * (spine.x - (0.164 * walk + 0.29 * run)) * lab.lean
      head.rotation.y += weight * 0.72 * (clip[2].rotation.y + (0.084 * walk + 0.148 * run) * swing)
      head.rotation.z += weight * clip[2].rotation.z * lab.head
    }
    if (pony)
      pony.rotation.set(
        -0.05 +
          (0.16 * walk + 0.41 * run - 0.16 * brake) +
          lab.cloth * (0.114 * moving * sin(2 * support - 0.8) + 0.06 * sin(time * 3)),
        -0.24 * turn + lab.cloth * (0.135 * sway * moving + 0.071 * cos(time * 2)),
        0,
      )
    inverseHip.copy(hips.quaternion).invert()
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1
      const { arm, fore } = arms[i],
        { thigh, shin, foot } = legs[i]
      const f = gait.feet[i]
      target
        .set(f.x - hipX, f.y - h, f.z - hipZ)
        .applyQuaternion(inverseHip)
        .sub(thigh.position)
      const bend = Math.acos(Math.min(1, target.length() / 0.882))
      const angle = Math.atan2(target.z, Math.hypot(target.x, target.y))
      thigh.rotation.set(-angle - bend, 0, Math.atan2(target.x, -target.y), 'ZXY')
      if (clip) {
        // Rotate the plane of the bent knee around hip-to-ankle so
        // the mocap knee track cannot pull a planted shoe off the deck.
        const angle = clip[3 + i * 6].rotation.y
        pole.setFromAxisAngle(axis.copy(target).normalize(), -angle * weight * 0.72)
        thigh.quaternion.premultiply(pole)
      }
      shin.rotation.x = bend * 2
      footPose.set(f.toe, (0.14 - 0.096 * moving) * side, 0)
      ankleRotation.setFromEuler(footPose)
      foot.quaternion
        .copy(hips.quaternion)
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .invert()
        .multiply(ankleRotation)
      const grip = idle * (side === 1 ? (future ? 0.46 : 1) : 0)
      const swingArm = side * cos(support - 0.16 + 0.29 * run)
      const power = (walk * 0.49 - slow * 0.145 + run * (future ? 0.985 : 0.88)) * lab.arms
      arm.rotation.set(
        0.048 + run * (future ? 0.015 : 0.14) + power * swingArm + grip * 0.41 + 0.175 * brake,
        side * (0.04 + run * 0.24),
        side * (0.119 + 0.017 * breath + 0.2 * grip + 0.07 * run + 0.15 * brake),
      )
      fore.rotation.set(
        -0.24 - walk * 0.17 - run * 1.275 + (0.147 * walk + 0.415 * run) * swingArm - grip * 1.25,
        0,
        side * (0.03 - grip * 0.53),
      )
      if (clip) {
        const swingWeight = weight * (1 - 0.48 * run) * Math.min(1, lab.arms)
        arm.quaternion.slerp(clip[6 + i * 6].quaternion, swingWeight * 0.85)
        fore.quaternion.slerp(clip[7 + i * 6].quaternion, swingWeight * 0.84)
      }
    }
    if (pose) {
      pose()
      inverseHip.copy(hips.quaternion).invert()
    }
    windDir.set(0.8, 0, -0.6).applyQuaternion(inverse.copy(root.quaternion).invert()).applyQuaternion(inverseHip)
    const air = wind * lab.cloth
    const trail = moving + run * 0.46 + brake * 0.36
    hem?.(time, phase, trail, air, windDir.x, windDir.z, lab.cloth, turn)
    windDir.applyQuaternion(inverse.copy(chest.quaternion).invert())
    ribbon(time, phase, Math.max(trail, brake * 1.075), air, windDir.x, windDir.z, lab.cloth, run, turn)
  }
  return { root, update, joints }
}
