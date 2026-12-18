import * as T from 'three/webgpu'
import { attribute, mix, positionWorld, smoothstep, uniform, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { floorPoint, pitch } from './region-view.ts'
import { enamel, jewel, plate, spun, type Finish } from './creatures.ts'
import { sites, type Area } from './world.ts'

const { PI, sin, cos } = Math
const coal: Finish = [0x281d20, 0x101524]
const stone: Finish = [0x685953, 0x242d43]
const sand: Finish = [0x968275, 0x3d4b5b]
const red: Finish = [0x922518, 0x202d46]
const silk: Finish = [0xb63c21, 0x182645]
const timber: Finish = [0x502719, 0x374464]
const bronze: Finish = [0xac6132, 0x526584]
const gold: Finish = [0xe9a349, 0xb6c7e2]
const tile: Finish = [0x243042, 0x233548]
const tileEdge: Finish = [0x3b414c, 0x446988]
const leaves: Finish = [0x466225, 0x127b78]
const lightLeaves: Finish = [0x98ac4e, 0x44b9a4]
const paper: Finish = [0xffb441, 0xff9618, 1.34]
const flame: Finish = [0xff5a21, 0xff6409, 1]
const neon: Finish = [0xe6a13d, 0x27eaff, 0.78]
const coral: Finish = [0x9f231c, 0xff593d, 0.83]
type Point = [number, number, number]
function box(f: Finish, w: number, h: number, d: number, x: number, y: number, z: number) {
  return enamel(new T.BoxGeometry(w, h, d).translate(x, y, z), f)
}
function pole(f: Finish, r: number, points: Point[]) {
  const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  return enamel(new T.TubeGeometry(path, Math.max(3, points.length - 1), r, 5, false), f)
}

// A row of tile ridges follows the curved slope, narrowing towards the
// ridge beam and lifting off the timber brackets at both outer corners.
function roof() {
  const parts: T.BufferGeometry[] = []
  function point(x: number, slope: number): Point {
    const t = Math.abs(slope)
    return [x * (0.58 + 0.46 * t), 3.27 + 0.46 * (1 - t) ** 1.7 + 0.17 * x ** 4 * (0.6 + 0.4 * t), slope * 0.624]
  }
  for (const side of [-1, 1]) {
    for (let i = -7; i <= 7; i++) {
      const strip = Array.from({ length: 6 }, (_, j) => point(i / 7, j * 0.2 * side))
      parts.push(pole(Math.abs(i) === 7 ? bronze : tileEdge, 0.036, strip))
      const [x, y, z] = strip[5]
      parts.push(enamel(new T.CylinderGeometry(0.038, 0.039, 0.045, 7).rotateX(PI / 2).translate(x, y, z), gold))
      if (i === 7) continue
      const faces: number[] = []
      for (let j = 0; j < 5; j++) {
        const a = point((i + 1) / 7, j * 0.2 * side),
          b = point((i + 1) / 7, (j + 1) * 0.2 * side)
        faces.push(...strip[j], ...a, ...b, ...strip[j], ...b, ...strip[j + 1])
      }
      const geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(faces, 3))
      geo.computeVertexNormals()
      parts.push(enamel(geo, tile))
    }
    parts.push(
      pole(
        bronze,
        0.034,
        Array.from({ length: 15 }, (_, i) => point((i - 7) / 7, side)),
      ),
      plate(timber, 0.035, [-0.562, 0], [0, 0.528], [0.562, 0])
        .rotateY(PI / 2)
        .translate(side * 0.59, 3.274, 0),
      jewel(gold, 0.664 * side, 3.899, 0, 0.071, 0.127, 0.066),
    )
  }
  parts.push(
    pole(tileEdge, 0.072, [
      [-0.74, 3.94, 0],
      [-0.548, 3.814, 0],
      [0, 3.77, 0],
      [0.548, 3.814, 0],
      [0.74, 3.94, 0],
    ]),
  )
  return parts
}

function banner() {
  return [
    box(silk, 0.464, 1.62, 0.045, 0, -0.81, 0),
    ...[-1, 1].map((s) => box(neon, 0.02, 1.51, 0.05, s * 0.198, -0.821, 0)),
    ...[-1, 1].map((s) => box(gold, 0.463, 0.036, 0.056, 0, -0.817 + 0.725 * s, 0)),
    ...[-1, 1].map((s) => box(coal, 0.061, 0.16, 0.05, s * 0.14, -0.025, 0)),
    ...[0.24, 0.14].map((w) =>
      box(w > 0.2 ? neon : red, w, w, 0.033, 0, 0, w > 0.2 ? 0.031 : 0.055)
        .rotateZ(PI / 4)
        .translate(0, -0.603, 0),
    ),
    ...[0, 1, 2, 3].map((i) => box(gold, 0.21 - 0.031 * i, 0.018, 0.021, 0, -1.046 - i * 0.085, 0.034)),
    ...[-1, 1].map((s) => jewel(bronze, s * 0.16, -1.715, 0, 0.042, 0.171, 0.03)),
  ]
}

function hangingLamp() {
  const parts = [
    spun(coal, [0.014, 0], [0.014, -0.289]),
    spun(gold, [0.099, -0.297], [0.102, -0.256], [0.046, -0.242], [0.016, -0.207]),
    spun(
      flame,
      [0.115, -0.326],
      [0.195, -0.411],
      [0.221, -0.487],
      [0.212, -0.652],
      [0.159, -0.761],
      [0.103, -0.795],
    ),
    spun(paper, [0.215, -0.469], [0.222, -0.489], [0.215, -0.641], [0.192, -0.686]),
    spun(coal, [0.123, -0.796], [0.134, -0.755]),
    spun(gold, [0.087, -0.823], [0.125, -0.799]),
    spun(coral, [0.038, -1.087], [0.014, -0.846]),
    jewel(gold, 0, -0.845, 0, 0.045, 0.054, 0.045),
  ]
  for (let i = 0; i < 8; i++)
    parts.push(
      pole(bronze, 0.009, [
        [0, -0.264, 0.077],
        [0, -0.408, 0.201],
        [0, -0.565, 0.228],
        [0, -0.72, 0.186],
        [0, -0.784, 0.107],
      ]).rotateY((i * PI) / 4),
    )
  return parts
}

function foreground() {
  const parts = [
    box(stone, 0.7, 0.14, 0.65, 0, 0.07, 0),
    box(sand, 0.601, 0.105, 0.57, 0, 0.185, 0),
    box(timber, 0.357, 0.18, 0.35, 0, 0.323, 0),
    box(coal, 0.512, 0.067, 0.514, 0, 0.44, 0),
    box(paper, 0.32, 0.394, 0.32, 0, 0.676, 0),
    box(bronze, 0.437, 0.053, 0.435, 0, 0.881, 0),
    enamel(new T.CylinderGeometry(0.082, 0.395, 0.135, 4).rotateY(PI / 4).translate(0, 0.961, 0), tile),
    jewel(gold, 0, 1.073, 0, 0.077, 0.106, 0.077),
    // Tea crate and low planter leave the top of the walking surface clear.
    box(timber, 0.51, 0.374, 0.465, 0, 0.201, 0).rotateY(-0.18).translate(-0.637, 0, 0.018),
    spun(stone, [0.16, 0], [0.223, 0.266], [0.188, 0.354], [0.171, 0.366], [0, 0.366]).translate(0.567, 0, 0.117),
    spun(bronze, [0.199, 0.323], [0.21, 0.356], [0.208, 0.374]).translate(0.567, 0, 0.117),
  ]
  for (const side of [-1, 1]) {
    for (const s of [-1, 1]) parts.push(box(coal, 0.048, 0.399, 0.048, side * 0.176, 0.677, s * 0.176))
    parts.push(
      box(coal, 0.377, 0.028, 0.377, 0, 0.673 + side * 0.124, 0),
      box(bronze, 0.016, 0.38, 0.026, side * 0.094, 0.675, 0.17),
      box(bronze, 0.026, 0.38, 0.016, side * 0.17, 0.675, 0.026),
      box(coal, 0.521, 0.027, 0.478, 0, 0.203 + 0.131 * side, 0)
        .rotateY(-0.18)
        .translate(-0.637, 0, 0.018),
      box(bronze, 0.055, 0.419, 0.497, side * 0.157, 0.218, 0)
        .rotateY(-0.18)
        .translate(-0.637, 0, 0.018),
    )
  }
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4
    const w = 0.16 + 0.085 * cos(a * 1.8)
    parts.push(
      jewel(i % 3 ? leaves : lightLeaves, 0, 0, 0, 0.048, 0.169 + 0.06 * cos(i * 2), 0.025)
        .rotateX(0.71 + 0.52 * sin(i * 5.6))
        .rotateY(a)
        .translate(0.567 + sin(a) * w, 0.51 + 0.06 * cos(i), 0.117 + cos(a) * w),
    )
  }
  return parts
}

function paving(length: number) {
  const parts: T.BufferGeometry[] = []
  const n = 12,
    step = length / n
  // The inlaid stones end flush with the shadow receiver. They never enter
  // collision and don't cast a bar-shaped shadow across the shop street.
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5) * step
    parts.push(box(i % 3 ? stone : sand, 0.456, 0.008, step - 0.019, 0, -0.002, z))
    for (const side of [-1, 1]) {
      parts.push(box(i % 2 ? bronze : timber, 0.084, 0.011, step - 0.018, side * 0.268, -0.0045, z))
      if (i % 2) parts.push(box(neon, 0.043, 0.006, 0.086, side * 0.269, 0.0005, z))
    }
  }
  return parts
}

export function street(scene: T.Scene) {
  const root = new T.Group()
  root.visible = false
  root.name = 'Market thresholds'
  scene.add(root)
  const night = uniform(0),
    power = uniform(1),
    radiance = uniform(1)
  const finish = new T.MeshStandardNodeMaterial({ side: T.DoubleSide, roughness: 0.66, metalness: 0.18 })
  const tint = mix(attribute('dayTint', 'vec3'), attribute('nightTint', 'vec3'), night)
  const contact = smoothstep(0, 0.74, positionWorld.y).mul(0.46).add(0.54)
  finish.colorNode = tint.mul(power.mul(0.53).add(0.47)).mul(contact)
  finish.emissiveNode = tint.mul(attribute('lamp', 'float')).mul(power)
  const shade = new T.MeshBasicNodeMaterial({ color: 0x1f0e13, transparent: true, depthWrite: false })
  const glow = new T.MeshBasicNodeMaterial({
    color: 0xff892a,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const radial = uv().sub(0.5).length()
  shade.opacityNode = smoothstep(0.09, 0.5, radial).oneMinus().mul(0.62)
  glow.opacityNode = smoothstep(0.02, 0.5, radial).oneMinus().pow(2).mul(radiance).mul(power)
  const plane = new T.PlaneGeometry()
  const model = new T.Group()
  function solid(name: string, geos: T.BufferGeometry[], cast = true) {
    const mesh = new T.Mesh(mergeGeometries(geos), finish)
    mesh.name = name
    mesh.castShadow = cast
    model.add(mesh)
    return mesh
  }
  function patch(parent: T.Object3D, material: T.Material, size: number, y: number, z: number) {
    const mesh = new T.Mesh(plane, material)
    mesh.position.set(0, y, z)
    mesh.rotation.x = material === glow ? -pitch : -PI / 2
    mesh.scale.setScalar(size)
    parent.add(mesh)
    return mesh
  }
  solid('mast', [
    box(stone, 0.813, 0.136, 0.716, 0, 0.077, 0),
    box(sand, 0.63, 0.155, 0.635, 0, 0.208, 0),
    box(stone, 0.568, 0.268, 0.578, 0, 0.378, 0),
    box(bronze, 0.586, 0.064, 0.587, 0, 0.516, 0),
    spun(red, [0.225, 0.51], [0.209, 0.83], [0.186, 2.838], [0.225, 3.154]),
    ...[0.6, 0.765, 2.623, 2.81].map((y) => spun(bronze, [0.23, y - 0.046], [0.242, y], [0.236, y + 0.046])),
    box(timber, 0.641, 0.147, 0.523, 0, 2.932, 0),
    box(timber, 1.693, 0.126, 0.447, 0, 3.079, 0),
    box(bronze, 1.446, 0.065, 0.595, 0, 3.179, 0),
    box(coal, 1.579, 0.066, 0.819, 0, 3.233, 0),
    ...[-1, 1].flatMap((side) => [
      box(gold, 0.069, 0.116, 0.469, side * 0.752, 3.078, 0),
      box(bronze, 0.529, 0.079, 0.123, 0, 0, 0)
        .rotateZ(side * 0.73)
        .translate(side * 0.31, 2.801, 0),
      box(silk, 0.033, 1.744, 0.026, 0.071 * side, 1.693, 0.187),
    ]),
  ])
  solid('tile eaves', roof())
  solid('transformer', [
    box(stone, 1.826, 0.178, 0.865, 0, 3.357, 0),
    box(neon, 1.848, 0.028, 0.872, 0, 3.349, 0),
    box(tile, 0.84, 0.11, 0.607, 0, 3.479, 0),
    box(coal, 0.361, 1.898, 0.18, 0, 1.693, 0.171),
    box(coral, 0.201, 0.048, 0.028, 0, 1.779, 0.268),
    box(neon, 0.045, 1.824, 0.047, -0.152, 1.698, 0.258),
    ...[-1, 1].map((side) => box(bronze, 0.041, 0.41, 0.042, side * 0.43, 3.644, -0.143)),
    ...[-1, 1].map((side) => jewel(coral, side * 0.43, 3.882, -0.143, 0.039, 0.061, 0.039)),
    ...Array.from({ length: 7 }, (_, i) =>
      box(i % 3 ? bronze : neon, 0.16, 0.032, 0.044, 0.024, 1.434 - i * 0.069, 0.266),
    ),
    pole(coal, 0.024, [
      [-0.802, 3.346, -0.32],
      [-0.651, 2.389, -0.31],
      [-0.309, 1.851, -0.306],
      [0, 1.668, -0.148],
    ]),
  ])
  solid('pennant', banner()).position.set(0.504, 3.05, 0.148)
  const lamp = solid('lamp', hangingLamp())
  lamp.position.set(-0.509, 3.021, 0.19)
  patch(lamp, glow, 1.415, -0.546, 0.223)
  patch(model, shade, 1.722, 0.013, 0)

  const at = (x: number, y: number) => floorPoint(x, y).multiplyScalar(sites.market.scale)
  const length = at(84, 360).distanceTo(at(84, 605))
  // Allow the paving beneath the brass inlay to keep its grain and reflected light.
  const inlay = new T.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.72 })
  inlay.colorNode = finish.colorNode
  inlay.emissiveNode = finish.emissiveNode
  inlay.opacityNode = attribute('lamp', 'float').mul(0.73).add(0.4)
  const strip = new T.Mesh(mergeGeometries(paving(length)), inlay)
  strip.name = 'threshold'
  strip.scale.x = 0.77
  strip.renderOrder = -1
  model.add(strip)
  const lantern = solid('lantern post', foreground())
  lantern.position.z = length
  lantern.scale.y = 0.93
  patch(model, glow, 1.24, 0.635, length + 0.18)
  patch(model, shade, 1.716, 0.012, length).scale.x = 2.923
  const pairs = [84, 1588].map((x, i) => {
    const group = i ? model.clone() : model
    const base = at(x, 360)
    const delta = at(x, 605).sub(base)
    group.position.copy(base)
    group.rotation.y = Math.atan2(delta.x, delta.z)
    group.scale.set(i ? 1 : -1, 0.956, 1)
    root.add(group)
    return {
      ancient: group.getObjectByName('tile eaves')!,
      future: group.getObjectByName('transformer')!,
      sign: group.getObjectByName('pennant')!,
      lamp: group.getObjectByName('lamp')!,
    }
  })

  return (area: Area, future: boolean, time: number, reduced: boolean, lit: boolean) => {
    root.visible = area === 'market'
    if (!root.visible) return
    night.value = Number(future)
    power.value = future && !lit ? 0.16 : 1
    const t = reduced ? 0 : time
    radiance.value = 0.56 + 0.043 * sin(t * 3.1) + 0.018 * sin(t * 9)
    for (const [i, pair] of pairs.entries()) {
      pair.ancient.visible = !future
      pair.future.visible = future
      pair.sign.rotation.x = future || reduced ? 0 : 0.074 * sin(t * 1.72 + i)
      pair.lamp.rotation.z = reduced ? 0 : 0.092 * sin(t * 1.49 + i * 1.3)
    }
  }
}
