import * as T from 'three/webgpu'
import { attribute, mix, smoothstep, uniform, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { azimuth, pitch, floorPoint, overStreet } from './region-view.ts'
import { enamel, jewel, plate, spun, type Finish } from './creatures.ts'
import { sites, type Area } from './world.ts'

type Power = { flow: boolean; power: boolean; bell: boolean; cleared: boolean; lit: boolean }
type Point = [x: number, y: number, z: number]
type Spot = 'market' | 'marsh' | 'ruins'
const { PI, sin, cos } = Math
const tau = 2 * PI
const iron: Finish = [0x30232a, 0x12172c]
const cedar: Finish = [0x68341d, 0x273349]
const bamboo: Finish = [0xb76a33, 0x4e668a]
const brass: Finish = [0xe5a74b, 0x82acc9]
const edge: Finish = [0xffdf94, 0xdafcff]
const stone: Finish = [0x686263, 0x374055]
const slate: Finish = [0x404650, 0x182236]
const red: Finish = [0xbd3616, 0xf63964]
const jade: Finish = [0x186655, 0x214596]
const amber: Finish = [0xff7d1c, 0x12e3ff, 1.42]
const silk: Finish = [0xffc85b, 0x66faff, 1.62]
const white: Finish = [0xfff2c1, 0xd1ffff, 1.25]
const spray: Finish = [0xa3fbff, 0x32e7ff, 1]
const ribbon: Finish = [0xee3817, 0xff2657, 0.92]

function box(f: Finish, w: number, h: number, d: number, ...at: Point) {
  return enamel(new T.BoxGeometry(w, h, d).translate(...at), f)
}

function disc(f: Finish, r: number, d: number, ...at: Point) {
  return enamel(new T.CylinderGeometry(r, r, d, 20).rotateX(PI / 2).translate(...at), f)
}

function ring(f: Finish, r: number, w: number, z: number, arc = tau) {
  return enamel(new T.TorusGeometry(r, w, 5, Math.max(5, Math.ceil(arc * 6)), arc).translate(0, 0, z), f)
}

function line(f: Finish, r: number, ...path: Point[]) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
  return enamel(new T.TubeGeometry(curve, path.length * 2, r, 5, false), f)
}

function mount(name: Spot, x: number, y: number) {
  const group = new T.Group()
  group.name = 'waterworks-' + name
  group.position.copy(floorPoint(x, y)).multiplyScalar(sites[name].scale)
  group.rotation.y = azimuth
  return group
}

function finish() {
  const night = uniform(0),
    intensity = uniform(0),
    restored = uniform(0)
  const surface = new T.MeshStandardNodeMaterial({ roughness: 0.52, metalness: 0.27, side: T.DoubleSide })
  const tint = mix(attribute('dayTint', 'vec3'), attribute('nightTint', 'vec3'), night)
  const light = attribute('lamp', 'float')
  const lamp = smoothstep(0.01, 0.3, light)
  const paint = mix(tint, uniform(new T.Color(0x47ffbf)), restored.mul(lamp))
  surface.colorNode = paint.mul(mix(1, intensity.mul(0.72).add(0.055), lamp))
  surface.emissiveNode = paint.mul(light).mul(intensity)
  return {
    surface,
    set(future: boolean, power: number, cleared = false) {
      night.value = Number(future)
      restored.value = Number(cleared)
      intensity.value = power
    },
  }
}

function join(parent: T.Object3D, material: T.Material, parts: T.BufferGeometry[], cast = true) {
  const model = new T.Mesh(mergeGeometries(parts), material)
  model.castShadow = cast
  parent.add(model)
  return model
}

// Soft falloff on the ground and on camera-facing lanterns. No point light
// is needed for every wick, keeping the number of lighting passes fixed.
function veil(parent: T.Object3D, at: Point, width: number, height: number, shadow = false, floor = false) {
  const mat = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    color: shadow ? 0x180d16 : 0xff9129,
    blending: shadow ? T.NormalBlending : T.AdditiveBlending,
  })
  const fade = uniform(shadow ? 0.72 : 0.6)
  mat.opacityNode = smoothstep(shadow ? 0.14 : 0, 0.5, uv().sub(0.5).length())
    .oneMinus()
    .pow(shadow ? 1 : 2)
    .mul(fade)
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), mat)
  mesh.position.set(...at)
  mesh.rotation.x = shadow || floor ? -PI / 2 : -pitch
  parent.add(mesh)
  return (on: number, tint: number) => {
    mesh.visible = on > 0
    mat.color.set(tint)
    fade.value = on
  }
}

function station() {
  const root = mount('marsh', 289, 406)
  const wheel = new T.Group()
  wheel.position.set(-0.46, 0, -1.79)
  wheel.rotation.y = 0.55
  root.add(wheel)
  const rotor = new T.Group()
  rotor.position.y = 1.84
  wheel.add(rotor)
  const flow = finish(),
    power = finish()
  const bronze = flow.surface
  veil(wheel, [0, 0.023, 0.08], 5.47, 2.64, true)
  veil(root, [0, 0.026, 0], 1.63, 1.43, true)
  const bed = [
    box(slate, 4.23, 0.19, 1.39, 0, 0.112, 0),
    box(jade, 3.91, 0.024, 1.05, 0, 0.225, 0),
    box(stone, 0.22, 0.298, 1.38, -2.01, 0.167, 0),
    box(stone, 0.22, 0.298, 1.38, 2.01, 0.167, 0),
    // Service pipe approaches from the left with a copper spout.
    box(cedar, 0.354, 2.55, 0.53, -2.09, 1.35, 0),
    box(brass, 0.408, 0.15, 0.58, -2.09, 2.49, 0),
    box(iron, 0.881, 0.157, 0.608, -1.905, 2.73, 0),
    box(bamboo, 0.935, 0.061, 0.669, -1.905, 2.83, 0),
    box(brass, 0.193, 0.082, 0.596, -1.54, 2.64, 0),
    box(iron, 0.289, 0.088, 0.621, -2.09, 0.435, 0),
    box(iron, 0.363, 0.066, 0.571, -2.09, 1.277, 0),
    box(bamboo, 0.071, 1.844, 0.046, -2.09, 1.378, 0.27),
    jewel(edge, -2.09, 1.277, 0.303, 0.054, 0.063, 0.031),
    jewel(edge, -2.09, 0.435, 0.325, 0.054, 0.063, 0.031),
    disc(iron, 0.142, 1.28, 0, 1.84, 0),
  ]
  for (const sign of [-1, 1]) {
    bed.push(
      box(stone, 4.215, 0.29, 0.215, 0, 0.175, sign * 0.617),
      box(bamboo, 4.24, 0.04, 0.231, 0, 0.328, sign * 0.617),
      box(cedar, 0.207, 1.7, 0.204, 0, 1.095, sign * 0.536),
      box(brass, 0.236, 0.113, 0.229, 0, 1.527, sign * 0.536),
      box(brass, 0.251, 0.079, 0.246, 0, 0.61, sign * 0.536),
      disc(brass, 0.221, 0.15, 0, 1.84, sign * 0.553),
      disc(iron, 0.159, 0.124, 0, 1.84, sign * 0.634),
      disc(silk, 0.099, 0.039, 0, 1.84, sign * 0.705),
    )
    for (const side of [-1, 1]) {
      bed.push(
        box(cedar, 0.153, 1.621, 0.155, 0, 0, 0)
          .rotateZ(side * 0.501)
          .translate(side * 0.437, 1.027, sign * 0.534),
        box(brass, 0.233, 0.109, 0.203, side * 0.829, 0.373, sign * 0.547),
      )
    }
  }
  join(wheel, bronze, bed)

  const wood: T.BufferGeometry[] = []
  const turbine: T.BufferGeometry[] = []
  for (const sign of [-1, 1]) {
    wood.push(
      ring(cedar, 1.361, 0.111, 0.296 * sign),
      ring(brass, 1.394, 0.023, 0.393 * sign),
      ring(bamboo, 0.802, 0.044, 0.24 * sign),
      disc(brass, 0.292, 0.102, 0, 0, sign * 0.322),
    )
    turbine.push(
      ring(iron, 1.409, 0.15, 0.274 * sign),
      ring(brass, 1.31, 0.042, 0.393 * sign),
      ring(jade, 0.543, 0.077, 0.303 * sign),
    )
  }
  for (let i = 0; i < 14; i++) {
    const angle = (tau * i) / 14
    wood.push(
      box(i % 2 ? cedar : bamboo, 0.116, 1.318, 0.102, 0, 0.758, 0.237).rotateZ(angle),
      box(cedar, 0.116, 1.318, 0.102, 0, 0.758, -0.237).rotateZ(angle),
      box(i % 2 ? bamboo : cedar, 0.282, 0.38, 0.716, 0, 1.408, 0).rotateZ(angle),
      box(iron, 0.287, 0.075, 0.741, 0, 1.43, 0).rotateZ(angle),
      jewel(edge, 0, 1.387, 0.388, 0.077, 0.076, 0.077).rotateZ(angle),
      box(brass, 0.145, 0.049, 0.124, 0, 0.764, 0.237).rotateZ(angle),
      box(i % 2 ? cedar : bamboo, 0.282, 0.052, 0.732, 0, 1.524, 0).rotateZ(angle),
    )
    turbine.push(
      plate(
        i % 2 ? slate : stone,
        0.433,
        [-0.187, 0.334],
        [-0.063, 0.979],
        [0.216, 1.371],
        [0.521, 1.287],
        [0.122, 0.867],
        [0.041, 0.368],
      ).rotateZ(angle),
      plate(amber, 0.469, [-0.067, 0.551], [0.029, 1.013], [0.167, 1.178], [0.074, 0.937]).rotateZ(angle),
    )
  }
  const marks: T.BufferGeometry[] = []
  for (let i = 0; i < 7; i++) {
    marks.push(
      ring(amber, 1.443, 0.036, 0.426, 0.655).rotateZ((tau * i) / 7),
      ring(white, 0.626, 0.033, 0.283, 0.562).rotateZ((tau * i) / 7),
      jewel(white, 0, 1.44, 0.433, 0.06, 0.069, 0.049).rotateZ((tau * i) / 7),
    )
  }
  const wooden = join(rotor, bronze, wood)
  const metal = join(rotor, bronze, turbine)
  const circuits = join(rotor, power.surface, marks, false)
  const core = veil(wheel, [0, 1.84, 0.791], 1.9, 1.9)
  const strip = join(
    wheel,
    power.surface,
    [
      line(
        jade,
        0.082,
        [-1.178, 0.341, -0.53],
        [-1.913, 1.024, -0.441],
        [-1.787, 2.781, -0.362],
        [-1.021, 3.356, -0.176],
      ),
      line(
        amber,
        0.046,
        [-1.178, 0.341, -0.434],
        [-1.913, 1.024, -0.34],
        [-1.787, 2.781, -0.26],
        [-1.021, 3.356, -0.079],
      ),
      line(
        jade,
        0.105,
        [1.206, 0.271, -0.212],
        [1.952, 1.09, -0.151],
        [1.875, 2.704, -0.17],
        [1.181, 3.36, -0.188],
      ),
      line(
        amber,
        0.056,
        [1.206, 0.271, -0.111],
        [1.952, 1.09, -0.044],
        [1.875, 2.704, -0.062],
        [1.181, 3.36, -0.08],
      ),
      box(amber, 4.07, 0.046, 0.033, 0, 0.202, 0.728),
      box(amber, 0.039, 1.24, 0.025, 0, 1.0, 0.661),
      line(
        amber,
        0.018,
        [-1.54, 2.853, 0.29],
        [-2.07, 2.839, 0.29],
        [-2.119, 1.711, 0.29],
        [-2.119, 0.306, 0.384],
      ),
    ],
    false,
  )
  // Free fall from the lip, followed by a short ballistic spray as the
  // bottom paddles carry water over the rim. All droplets share one mesh.
  const falls = new T.InstancedMesh(enamel(new T.OctahedronGeometry(), spray), bronze, 58)
  falls.frustumCulled = false
  wheel.add(falls)
  const point = new T.Object3D()
  const stream = join(
    wheel,
    bronze,
    [
      line(
        [0x278e9e, 0x1da1f7, 0.5],
        0.109,
        [-1.585, 2.601, -0.124],
        [-1.454, 2.264, -0.091],
        [-1.421, 1.845, -0.032],
        [-1.452, 1.368, -0.081],
      ),
      line(
        [0x55c9bd, 0x069dd3, 0.36],
        0.112,
        [-1.587, 2.601, 0.128],
        [-1.507, 2.364, 0.115],
        [-1.398, 1.976, 0.131],
        [-1.395, 1.626, 0.096],
      ),
      line(
        spray,
        0.018,
        [-1.584, 2.601, 0.229],
        [-1.49, 2.328, 0.233],
        [-1.408, 1.985, 0.233],
        [-1.384, 1.524, 0.183],
      ),
      line(
        spray,
        0.027,
        [-1.673, 2.596, -0.122],
        [-1.584, 2.247, -0.159],
        [-1.546, 1.987, -0.179],
        [-1.56, 1.758, -0.17],
      ),
    ],
    false,
  )

  // The valve stands at the interaction point, in front of the wheel.
  join(root, bronze, [
    spun(stone, [0.606, 0], [0.608, 0.113], [0.441, 0.175], [0.391, 0.243], [0.179, 0.247]),
    spun(brass, [0.411, 0.181], [0.412, 0.216], [0.283, 0.258]),
    spun(iron, [0.214, 0.212], [0.167, 0.362], [0.167, 0.823], [0.245, 0.914], [0.225, 1.018]),
    spun(brass, [0.185, 0.337], [0.188, 0.406]),
    spun(amber, [0.173, 0.471], [0.173, 0.52]),
    box(cedar, 0.782, 0.452, 0.435, 0, 0.959, 0),
    box(brass, 0.834, 0.076, 0.467, 0, 1.21, 0),
    box(iron, 0.668, 0.231, 0.246, 0, 0.947, 0.195),
    disc(brass, 0.144, 0.195, 0, 0.933, 0.256),
  ])
  const handle = join(root, bronze, [
    ring(red, 0.346, 0.053, 0),
    ring(brass, 0.276, 0.019, 0),
    ...Array.from({ length: 5 }, (_, i) => box(brass, 0.048, 0.298, 0.053, 0, 0.162, 0).rotateZ((tau * i) / 5)),
    disc(iron, 0.117, 0.148, 0, 0, 0),
    jewel(silk, 0, 0, 0.071, 0.086, 0.086, 0.052),
    disc(iron, 0.048, 0.23, 0, 0.347, 0.093),
    disc(amber, 0.065, 0.115, 0, 0.347, 0.211),
  ])
  handle.position.set(0, 0.932, 0.389)
  let start = 0,
    open = false
  return {
    root,
    update(future: boolean, t: number, reduced: boolean, state: Power) {
      const flowing = state.flow
      if (flowing !== open) {
        open = flowing
        start = t
      }
      flow.set(future, flowing ? 1 : 0.01)
      power.set(future, state.power ? 1.15 + 0.18 * sin(3.2 * t) : 0.025)
      wooden.visible = !future
      metal.visible = circuits.visible = strip.visible = future
      rotor.rotation.z = flowing && !reduced ? (t - start) * 0.81 : 0
      handle.rotation.z = (future ? state.power : flowing) ? -1.43 : 0.75
      core(flowing ? (state.power ? 0.88 : 0.38) : 0, future ? 0x23eaff : 0xff951c)
      stream.visible = falls.visible = flowing
      if (flowing) {
        for (let i = 0; i < falls.count; i++) {
          const u = (t * 1.75 + i * 0.618034) % 1
          const speed = 0.51 + 0.41 * sin(17.7 * i)
          const free = i < 30
          const x = free ? -1.549 + 0.118 * sin(i * 15.1) + 0.117 * u : 0.736 * cos(i) + u * speed * 0.62
          const y = free ? 2.6 - 2.29 * u * u : 0.314 + u * (1 - u) * (0.93 + 1.27 * speed)
          point.position.set(x, y, (free ? 0.267 : 0.498) * sin(21.2 * i))
          const r = 0.021 + 0.009 * sin(i * 3.71)
          point.scale.set(r, free ? 0.051 + 0.14 * u : r * (1.45 + u), r)
          point.rotation.z = free ? 0 : u - 0.5
          point.updateMatrix()
          falls.setMatrixAt(i, point.matrix)
        }
        falls.instanceMatrix.needsUpdate = true
      }
    },
  }
}

// The eaves lie behind the merchants. Place the suspension points a fixed
// camera distance away, so the ropes follow the painted roofline precisely.
function garland(parent: T.Group, material: T.Material) {
  const scale = sites.market.scale
  const pegs = [
    [82, 127],
    [413, 89],
    [683, 104],
    [980, 87],
    [1323, 88],
    [1588, 119],
  ]
  const cords: T.BufferGeometry[] = []
  const knots: T.Vector3[] = []
  const at = (x: number, y: number) => overStreet(x, y).multiplyScalar(scale)
  for (let i = 1; i < pegs.length; i++) {
    const [x0, y0] = pegs[i - 1]
    const [x1, y1] = pegs[i]
    const path = (u: number) => at(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + 36 * u * (1 - u) * 4)
    cords.push(line(iron, 0.017, ...Array.from({ length: 7 }, (_, j) => path(j / 6).toArray() as Point)))
    for (let j = 0; j < 3; j++) {
      const p = path((j + 1) * 0.25)
      const drop = 0.136 + 0.084 * (j % 2)
      cords.push(box(cedar, 0.023, drop, 0.023, p.x, p.y - drop * 0.5, p.z))
      knots.push(p.clone().add(new T.Vector3(0, -drop - 0.224, 0)))
    }
  }
  join(parent, material, cords, false)
  const lamps = new T.InstancedMesh(
    mergeGeometries([
      spun(
        ribbon,
        [0.066, -0.159],
        [0.147, -0.117],
        [0.178, -0.042],
        [0.178, 0.083],
        [0.144, 0.156],
        [0.087, 0.177],
      ),
      spun(silk, [0.178, -0.088], [0.19, -0.062], [0.19, 0.073], [0.169, 0.117]),
      spun(iron, [0.055, 0.167], [0.106, 0.182], [0.104, 0.213], [0.025, 0.22]),
      spun(brass, [0.053, -0.207], [0.089, -0.199], [0.099, -0.153], [0.049, -0.141]),
      spun(red, [0.031, -0.332], [0.017, -0.202]),
    ]),
    material,
    knots.length,
  )
  const light = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending })
  light.opacityNode = smoothstep(0.036, 0.5, uv().sub(0.5).length()).oneMinus().pow(2).mul(0.675)
  const haloes = new T.InstancedMesh(new T.PlaneGeometry(1.13, 1.13), light, knots.length)
  const pivot = new T.Object3D()
  const tangent = new T.Vector3(cos(azimuth), 0, -sin(azimuth))
  knots.forEach((p, i) => {
    pivot.position.copy(p)
    pivot.rotation.set(-pitch, azimuth, 0, 'YXZ')
    pivot.updateMatrix()
    haloes.setMatrixAt(i, pivot.matrix)
  })
  parent.add(lamps, haloes)
  return (active: boolean, future: boolean, t: number) => {
    haloes.visible = active
    light.color.set(future ? 0x0eeaff : 0xff9030)
    knots.forEach((p, i) => {
      pivot.rotation.set(0, azimuth, 0.098 * sin(1.76 * t + 0.63 * i), 'YXZ')
      pivot.position.copy(p)
      pivot.position.addScaledVector(tangent, 0.023 * sin(1.76 * t + 0.63 * i))
      pivot.scale.set(1, future ? 1.16 : 1, 1)
      pivot.updateMatrix()
      lamps.setMatrixAt(i, pivot.matrix)
    })
    lamps.instanceMatrix.needsUpdate = true
  }
}

function beacon() {
  const root = new T.Group()
  root.name = 'market-lights'
  const post = mount('market', 1030, 658)
  post.scale.setScalar(0.78)
  root.add(post)
  const lamp = finish()
  const festoon = finish()
  const strings = garland(root, festoon.surface)
  lamp.surface.transparent = true
  veil(post, [0, 0.022, 0], 2.43, 1.96, true)
  const pool = veil(post, [0, 0.035, 0], 4.42, 3.9, false, true)
  const glow = veil(post, [0, 1.953, 0.38], 2.51, 2.47)
  const structure = [
    spun(slate, [0.533, 0.008], [0.533, 0.135], [0.471, 0.189], [0.456, 0.279], [0.299, 0.354]),
    spun(stone, [0.492, 0.164], [0.502, 0.188], [0.474, 0.252], [0.445, 0.268]),
    spun(
      iron,
      [0.342, 0.266],
      [0.311, 0.415],
      [0.218, 0.489],
      [0.196, 0.695],
      [0.122, 0.751],
      [0.122, 1.188],
      [0.304, 1.457],
    ),
    spun(brass, [0.32, 0.336], [0.319, 0.391], [0.209, 0.513], [0.193, 0.526]),
    spun(amber, [0.205, 0.539], [0.205, 0.614]),
    spun(brass, [0.139, 1.071], [0.139, 1.122], [0.23, 1.255], [0.216, 1.269]),
    spun(iron, [0.22, 1.256], [0.452, 1.386], [0.452, 1.449], [0.34, 1.511]),
    spun(brass, [0.456, 1.433], [0.456, 1.472]),
    spun(iron, [0.318, 2.252], [0.402, 2.322], [0.437, 2.365]),
  ]
  const paper = [
    spun(silk, [0.261, 1.471], [0.312, 1.585], [0.312, 2.222], [0.249, 2.332]),
    spun(amber, [0.316, 1.522], [0.326, 1.574], [0.326, 1.624]),
    spun(amber, [0.326, 2.161], [0.326, 2.224], [0.293, 2.264]),
    spun(cedar, [0.651, 2.261], [0.656, 2.326], [0.49, 2.345], [0.243, 2.528], [0.114, 2.674], [0, 2.714]),
    spun(slate, [0.635, 2.335], [0.485, 2.378], [0.244, 2.576], [0.101, 2.708], [0, 2.733]),
    jewel(brass, 0, 2.729, 0, 0.104, 0.167, 0.104),
  ]
  const grid = [
    spun(jade, [0.292, 2.313], [0.459, 2.362], [0.397, 2.518], [0.211, 2.546]),
    spun(amber, [0.446, 2.363], [0.431, 2.397]),
    spun(amber, [0.321, 1.509], [0.307, 1.551]),
  ]
  for (let i = 0; i < 6; i++) {
    const angle = (tau * (i + 0.5)) / 6
    structure.push(
      box(brass, 0.055, 0.827, 0.088, 0, 1.903, 0.33).rotateY(angle),
      jewel(edge, 0, 0.354, 0.329, 0.066, 0.091, 0.044).rotateY(angle),
      box(amber, 0.028, 0.356, 0.031, 0, 0.912, 0.118).rotateY(angle),
    )
    paper.push(
      line(
        brass,
        0.025,
        [0, 2.701, 0.09],
        [0, 2.537, 0.284],
        [0, 2.368, 0.47],
        [0, 2.326, 0.574],
        [0, 2.411, 0.737],
      ).rotateY(angle),
      jewel(red, 0, 2.347, 0.663, 0.038, 0.107, 0.047).rotateY(angle),
      jewel(brass, 0, 2.17, 0.66, 0.034, 0.093, 0.032).rotateY(angle),
      box(cedar, 0.126, 0.126, 0.048, 0, 0, 0)
        .rotateZ(0.785)
        .translate(0, 1.914, 0.321)
        .rotateY(angle - PI / 6),
      jewel(brass, 0, 1.914, 0.349, 0.057, 0.057, 0.014).rotateY(angle - PI / 6),
      ...[-1, 1].map((sign) =>
        box(cedar, 0.022, 0.228, 0.034, 0, 0, 0)
          .rotateZ(sign * 0.71)
          .translate(0.07 * sign, 2.078, 0.314)
          .rotateY(angle - PI / 6),
      ),
      ...[-1, 1].map((sign) =>
        box(cedar, 0.022, 0.228, 0.034, 0, 0, 0)
          .rotateZ(sign * 0.71)
          .translate(-0.07 * sign, 1.748, 0.314)
          .rotateY(angle - PI / 6),
      ),
    )
    grid.push(
      box(jade, 0.092, 1.02, 0.121, 0, 1.986, 0.35).rotateY(angle),
      box(amber, 0.044, 0.625, 0.13, 0, 1.903, 0.369).rotateY(angle),
      jewel(white, 0, 2.543, 0.317, 0.034, 0.161, 0.049).rotateY(angle),
    )
  }
  join(post, lamp.surface, structure)
  const old = join(post, lamp.surface, paper)
  const neon = join(post, lamp.surface, grid)
  const relay = join(
    post,
    lamp.surface,
    [
      jewel(silk, 0, 0, 0, 0.164, 0.321, 0.164),
      ring(amber, 0.251, 0.021, 0).rotateY(0.643),
      ring(white, 0.238, 0.011, 0).rotateY(-0.83),
    ],
    false,
  )
  relay.position.y = 1.92
  return {
    root,
    update(future: boolean, t: number, _reduced: boolean, state: Power, occlusion = 0) {
      lamp.surface.opacity = 1 - 0.87 * occlusion
      festoon.set(future, state.power ? 1.21 : 0.015)
      // The restored grid powers only the strings. The thirteenth light waits for the keeper.
      const strength = state.lit ? 1 : state.power ? 0.18 + 0.09 * sin(t * 2.15) : 0
      lamp.set(future, 0.015 + strength * (1.21 + 0.11 * sin(2.15 * t)))
      old.visible = !future
      neon.visible = relay.visible = future
      relay.rotation.y = 0.67 * t
      strings(state.power, future, t)
      const tint = future ? 0x27edff : 0xff9036
      pool(strength * 0.52, tint)
      glow(strength * 0.94 * (1 - occlusion), tint)
    },
  }
}

function pyre() {
  const root = new T.Group()
  root.name = 'twin-braziers'
  const fire = finish()
  const shaft = [
    spun(slate, [0.42, 0], [0.42, 0.171], [0.383, 0.213], [0.381, 0.342], [0.241, 0.426]),
    spun(brass, [0.391, 0.205], [0.391, 0.248]),
    spun(iron, [0.271, 0.337], [0.256, 0.533], [0.162, 0.811], [0.179, 1.097], [0.275, 1.225], [0.271, 1.299]),
    spun(brass, [0.27, 0.431], [0.274, 0.493], [0.202, 0.627], [0.196, 0.692]),
    spun(brass, [0.188, 1.042], [0.232, 1.126], [0.218, 1.167]),
    spun(amber, [0.237, 1.186], [0.251, 1.237]),
    spun(stone, [0.221, 1.232], [0.352, 1.368], [0.437, 1.664], [0.419, 1.731], [0, 1.731]),
    spun(brass, [0.389, 1.421], [0.413, 1.546], [0.398, 1.546]),
    spun(iron, [0.439, 1.612], [0.47, 1.648], [0.468, 1.692], [0.426, 1.718]),
    spun(amber, [0.343, 1.73], [0.347, 1.752], [0, 1.755]),
  ]
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6
    shaft.push(
      plate(
        brass,
        0.048,
        [0.272, 1.298],
        [0.413, 1.396],
        [0.516, 1.787],
        [0.561, 1.89],
        [0.411, 1.802],
        [0.362, 1.499],
      ).rotateY(a + PI / 2),
      jewel(ribbon, 0, 1.489, 0.423, 0.056, 0.104, 0.036).rotateY(a),
      box(brass, 0.06, 0.556, 0.043, 0, 0.848, 0.176).rotateY(a),
      jewel(amber, 0, 0.832, 0.212, 0.061, 0.123, 0.047).rotateY(a),
    )
  }
  const base = mergeGeometries(shaft)
  // A pinched, recurving flame profile. Rotate the side flames around the
  // bowl; each curve rises from the same bed of coals.
  function wick(f: Finish, h: number, r: number, bend: number) {
    const geo = new T.CylinderGeometry(0.001, r, h, 7, 8)
    const pos = geo.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const u = (pos.getY(i) + h * 0.5) / h
      const radius = 0.76 + 0.62 * sin(PI * Math.min(1, 1.43 * u))
      const lean = bend * (0.74 * sin(tau * u) * sin(u * PI) + u)
      pos.setXYZ(i, pos.getX(i) * radius + lean, h * u, pos.getZ(i) * radius)
    }
    geo.computeVertexNormals()
    return enamel(geo, f)
  }
  const tongues: T.BufferGeometry[] = [wick(white, 0.86, 0.165, 0.113)]
  for (let i = 0; i < 9; i++) {
    const a = (i * tau) / 9
    tongues.push(
      wick(i % 2 ? amber : silk, 0.496 + 0.133 * sin(i * 4.31), 0.122, 0.044)
        .translate(0.153, 0, 0.05)
        .rotateY(a),
    )
  }
  const plume = mergeGeometries(tongues)
  const pair = [697, 1032].map((x) => {
    const post = mount('ruins', x, 380)
    root.add(post)
    const pillar = new T.Mesh(base, fire.surface)
    pillar.castShadow = true
    const flame = new T.Mesh(plume, fire.surface)
    flame.position.y = 1.741
    const embers = new T.InstancedMesh(enamel(new T.OctahedronGeometry(), white), fire.surface, 11)
    embers.frustumCulled = false
    post.add(pillar, flame, embers)
    veil(post, [0, 0.021, 0], 1.95, 1.66, true)
    const pool = veil(post, [0, 0.032, 0], 3.53, 3.53, false, true)
    const halo = veil(post, [0, 2.002, 0.283], 2.898, 2.898)
    return { flame, embers, pool, halo }
  })
  const ember = new T.Object3D()
  return {
    root,
    update(future: boolean, t: number, _reduced: boolean, state: Power) {
      fire.set(future, state.bell ? 1.42 + 0.21 * sin(t * 4) : 0, state.cleared)
      for (const [i, { flame, embers, pool, halo }] of pair.entries()) {
        const phase = t * 6.1 + i * 2.15
        const tint = state.cleared ? 0x4dffc9 : future ? 0x27c6ff : 0xff661b
        flame.visible = embers.visible = state.bell
        pool(state.bell ? 0.55 : 0, tint)
        halo(state.bell ? 0.92 + 0.15 * cos(phase) : 0, tint)
        if (!state.bell) continue
        flame.scale.y = 1 + 0.144 * sin(phase) + 0.151 * cos(phase * 1.98)
        flame.rotation.z = 0.078 * sin(phase * 0.61)
        flame.rotation.y = t * 2.2 + i
        for (let j = 0; j < embers.count; j++) {
          const u = (0.75 * t + 0.618 * j + i * 0.531) % 1
          const angle = 2.4 * j + i
          ember.position.set(0.28 * cos(angle) + 0.101 * sin(phase + j) * u, 1.92 + 1.2 * u, 0.21 * sin(angle))
          const r = 0.025 * (1 - u)
          ember.scale.set(r, r * 2.31, r)
          ember.updateMatrix()
          embers.setMatrixAt(j, ember.matrix)
        }
        embers.instanceMatrix.needsUpdate = true
      }
    },
  }
}

export function waterworks(scene: T.Scene) {
  const set = { marsh: station(), market: beacon(), ruins: pyre() }
  const locations = Object.values(set)
  for (const item of locations) {
    item.root.visible = false
    scene.add(item.root)
  }
  const relative = new T.Vector3()
  const lamp = floorPoint(1030, 658).multiplyScalar(sites.market.scale)
  return (
    area: Area,
    future: boolean,
    time: number,
    reduced: boolean,
    state: Power,
    player: T.Vector3,
    camera: T.Camera,
  ) => {
    const current = area === 'market' || area === 'marsh' || area === 'ruins' ? set[area] : null
    for (const item of locations) item.root.visible = item === current
    // Fade the lantern only when it projects in front of the player.
    let covered = 0
    if (current === set.market) {
      relative
        .subVectors(player, lamp)
        .transformDirection(camera.matrixWorldInverse)
        .multiplyScalar(player.distanceTo(lamp))
      if (relative.z < 0)
        covered =
          (1 - T.MathUtils.smoothstep(Math.abs(relative.x), 0.34, 0.96)) *
          (1 - T.MathUtils.smoothstep(relative.y, 1.1, 2.65))
    }
    current?.update(future, reduced ? 0 : time, reduced, state, covered)
  }
}
