import * as T from 'three/webgpu'
import { extent, sites } from './city-map'
import { cameraPosition, positionWorld, smoothstep, uniform } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { PI, sin, cos, abs } = Math
const sides = [-1, 1]
const setback = extent - 60
type Point = [number, number, number]

// Static props are merged by neighbourhood and finish, with separate moving
// assemblies for the ferries, hoist and the brass armillary.
export function portsArt(scene: T.Scene, night: boolean) {
  const dark = night ? 0x0e192b : 0x40261e,
    deep = night ? 0x1f3c50 : 0x163d42
  const bronze = night ? 0x547692 : 0xbe7833,
    timber = night ? 0x37404e : 0x854223
  const red = night ? 0xb33063 : 0xb82f22,
    jade = night ? 0x176680 : 0x21816c
  const amber = night ? 0xff9370 : 0xffd26f,
    ice = night ? 0x46f3ff : 0xf5d9a2
  const glow = night ? 0xff397a : 0xff7737,
    stone = night ? 0x303b51 : 0x9a8e7f
  const face = new T.MeshStandardNodeMaterial({
    alphaTest: 0.45,
    vertexColors: true,
    side: T.DoubleSide,
    roughness: night ? 0.54 : 0.83,
    metalness: night ? 0.33 : 0.09,
  })
  const bulb = new T.MeshBasicNodeMaterial({ alphaTest: 0.45, vertexColors: true, side: T.DoubleSide })
  // Cut a narrow sight line through ropes, sails and tower instruments.
  // The rest of the landmark stays visible even during a long jump.
  const target = uniform(new T.Vector3())
  const sight = cameraPosition.sub(target)
  const t = positionWorld.sub(target).dot(sight).div(sight.dot(sight).max(0.001)).clamp(0, 1)
  const along = target.add(sight.mul(t))
  face.opacityNode = smoothstep(0.61, 1.12, along.sub(positionWorld).length())
  bulb.opacityNode = face.opacityNode
  const solids: T.BufferGeometry[] = [],
    lights: T.BufferGeometry[] = []
  const tint = new T.Color()
  const cube = new T.BoxGeometry()
  const pole = new T.CylinderGeometry(1, 1, 1, 8)
  const q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    vector = new T.Vector3()
  function add(g: T.BufferGeometry, color: number, lit = false) {
    tint.setHex(color)
    const c = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < c.length; i += 3) tint.toArray(c, i)
    g.setAttribute('color', new T.BufferAttribute(c, 3))
    ;(lit ? lights : solids).push(g)
  }
  function merge(x = 0, y = 0, z = 0) {
    const parent = new T.Group()
    parent.position.set(x, y, z)
    for (const batch of [solids, lights]) {
      if (!batch.length) continue
      const mesh = new T.Mesh(mergeGeometries(batch), batch === solids ? face : bulb)
      mesh.castShadow = mesh.receiveShadow = batch === solids
      parent.add(mesh)
      for (const g of batch) g.dispose()
      batch.length = 0
    }
    scene.add(parent)
    return parent
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    lit = false,
    yaw = 0,
    roll = 0,
  ) {
    add(cube.clone().scale(w, h, d).rotateZ(roll).rotateY(yaw).translate(x, y, z), color, lit)
  }
  function disc(x: number, y: number, z: number, r: number, h: number, color: number, lit = false) {
    add(pole.clone().scale(r, h, r).translate(x, y, z), color, lit)
  }
  function beam(a: Point, b: Point, w: number, color: number, lit = false) {
    vector.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const len = vector.length()
    q.setFromUnitVectors(up, vector.normalize())
    add(
      cube
        .clone()
        .scale(w, len, w)
        .applyQuaternion(q)
        .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
      color,
      lit,
    )
  }
  function cloth(a: Point, b: Point, c: Point, d: Point, color: number, lit = false) {
    const g = new T.PlaneGeometry()
    const pos = g.attributes.position
    pos.setXYZ(0, ...a)
    pos.setXYZ(1, ...b)
    pos.setXYZ(2, ...c)
    pos.setXYZ(3, ...d)
    g.computeVertexNormals()
    add(g, color, lit)
  }
  function hoop(
    x: number,
    y: number,
    z: number,
    r: number,
    w: number,
    color: number,
    lit = false,
    rx = 0,
    ry = 0,
  ) {
    add(new T.TorusGeometry(r, w, 5, 40).rotateX(rx).rotateY(ry).translate(x, y, z), color, lit)
  }
  function lantern(x: number, y: number, z: number, r: number) {
    disc(x, y, z, r, r * 2, glow, true)
    for (const side of sides) disc(x, y + side * r, z, r * 0.88, r * 0.26, bronze)
    box(x, y - r * 1.62, z, r * 0.18, r * 1.07, r * 0.18, ice, true)
  }
  // The actual deck is a crate collider. Lift the prow and taper the
  // keel outside it, keeping the flat timber panels free to land on.
  function boat(x: number, z: number, w: number, d: number, h: number) {
    const broad = h > 1,
      half = w * 0.5
    const base = broad ? 0.28 : -0.16
    for (const a of sides) {
      for (const b of sides) {
        const start: Point = [x, h - 0.04, z + b * (d * 0.5 + 0.05)]
        const mid: Point = [x + a * (half - 0.32), h - 0.04, z + b * (d * 0.5 + 0.04)]
        const end: Point = [x + a * (half + 0.9), h + 0.22, z + b * 0.28]
        const tip: Point = [x + a * (half + 1.27), h + (broad ? 0.56 : 0.36), z]
        const inner: Point = [x, base, z + b * (d * 0.5 + 0.04)]
        const center: Point = [x + a * half, base, z + b * (d * 0.5 + 0.02)]
        const outer: Point = [x + a * (half + 0.42), base + 0.19, z + b * 0.22]
        cloth(start, mid, inner, center, broad ? deep : timber)
        cloth(mid, end, center, outer, broad ? jade : deep)
        cloth(end, tip, outer, [x + a * (half + 0.58), base + 0.18, z], dark)
        beam(start, mid, 0.083, bronze)
        beam(mid, end, 0.083, bronze)
        beam(end, tip, 0.082, bronze)
        if (broad) {
          cloth(
            [x + a * (half - 0.4), h - 0.03, z],
            [x + a * (half - 0.32), h - 0.03, z + b * d * 0.5],
            tip,
            end,
            deep,
          )
          for (let j = 0; j < 4; j++)
            box(
              x + a * half * 0.5,
              h - 0.26 - j * 0.32,
              z + b * (d * 0.5 + 0.067),
              half,
              0.04,
              0.038,
              j % 2 ? bronze : ice,
              night && j === 0,
            )
          for (let j = 0; j < 6; j++)
            disc(x + a * (j + 0.5) * 0.49, h - 0.43, z + b * (d * 0.5 + 0.13), 0.085, 0.12, amber, true)
        }
      }
      if (broad) {
        const xx = x + a * (half + 0.14)
        for (let j = 0; j < 4; j++)
          disc(xx, 0.5 + j * 0.19, z, 0.52 + j * 0.036, 0.143, j === 1 ? ice : dark, j === 1)
        lantern(xx, h + 0.37, z, 0.176)
      }
    }
    if (!broad) {
      // Narrow flat cargo tied against the gunwale.
      for (let j = 0; j < 4; j++) {
        const u = x + (-1.5 + j) * 0.58
        box(u, h + 0.118, z - d * 0.36, 0.53, 0.231, 0.36, timber)
        box(u, h + 0.119, z - d * 0.36, 0.052, 0.25, 0.379, amber, night)
      }
    }
  }
  boat(-54 - setback, 12.5, 5.6, 1.74, 0.55)
  boat(-37.5 - setback, 12.5, 5, 1.62, 0.52)
  merge()
  const sails: T.Group[] = []
  for (const side of sides) {
    const x = 10.5 * side
    boat(x, 44.5 + setback, 6.66, 3.34, 2.04)
    merge()
    if (!night) {
      // Segmented silk sail along the far edge. Bamboo battens bow out
      // under the prevailing wind and the upper panels narrow towards the mast.
      disc(0, 2, 0, 0.081, 4, dark)
      disc(0, 4.13, 0, 0.113, 0.26, bronze)
      const sail = (i: number, u: number): Point => {
        const f = i / 6
        return [-0.83 + 0.52 * f + u * (3.52 - 1.47 * f), 0.18 + 3.22 * f + 0.45 * u, 0.44 * sin(PI * u)]
      }
      for (let i = 0; i <= 6; i++)
        for (let j = 0; j < 5; j++) {
          const a = j / 5,
            b = (j + 1) / 5
          beam(sail(i, a), sail(i, b), 0.036, bronze)
          if (i < 6)
            cloth(
              sail(i + 1, a),
              sail(i + 1, b),
              sail(i, a),
              sail(i, b),
              i === 4 || i === 0 ? ice : side > 0 ? red : jade,
            )
        }
      for (const s of sides) {
        beam([0, 3.83, 0], [s * 3, 0.07, 0.46], 0.025, timber)
        lantern(2.78 * s, 0.42, 0.19, 0.135)
      }
      cloth([-0.06, 4.08, 0], [-1.6, 3.97, 0.25], [-0.06, 3.74, 0], [-1.16, 3.66, 0.2], red)
    } else {
      // Vector pods on the same mounts replace the sails after switching.
      for (const i of sides) {
        beam([0, 0, 0], [i * 2.32, 1.37, -0.41], 0.25, bronze)
        beam([0, 0.15, 0.18], [i * 2.32, 1.52, -0.27], 0.05, ice, true)
        const xx = i * 2.42
        for (const [r, c] of [
          [0.82, dark],
          [0.65, side < 0 ? glow : ice],
          [0.49, deep],
        ]) {
          hoop(xx, 1.74, -0.32, r, 0.074, c, r === 0.65)
        }
        for (let j = 0; j < 8; j++) {
          const a = (j * PI) / 4
          box(xx + 0.31 * cos(a), 1.74 + 0.31 * sin(a), -0.32, 0.48, 0.132, 0.077, bronze, false, 0, a + 0.35)
        }
        box(xx, 1.74, -0.32, 0.28, 0.28, 0.28, ice, true)
      }
      box(0, 0.55, 0, 1.88, 1.1, 0.56, deep)
      box(0, 0.72, 0.27, 1.63, 0.32, 0.12, ice, true)
      for (const i of [-1, 0, 1]) box(i * 0.52, 0.72, 0.31, 0.082, 0.48, 0.18, dark)
    }
    sails.push(merge(x, 2.04, 42.92 + setback))
  }

  // Pier hoists have one fixed base, a multi-truss boom, a rigid stay and
  // a hanging load which sways around its top fixing.
  const hoists: T.Group[] = []
  for (const [x, z, k] of [
    [-56.9 - setback, 17.88, 1],
    [-extent - 0.7, -3, 0.84],
    [-extent - 0.68, 39, 1.15],
  ]) {
    for (const side of sides) {
      beam([x, 0, z + side * 0.83], [x, k * 6.12, z + side * 0.46], 0.27, deep)
      beam([x, k * 3.35, z + side * 0.58], [x + k * 6.86, k * 7.17, z + side * 0.58], 0.21, timber)
      beam([x, k * 6.12, z + side * 0.46], [x + k * 6.86, k * 7.17, z + side * 0.58], 0.16, red)
      beam([x, k * 8.2, z + side * 0.45], [x + k * 6.86, k * 7.17, z + side * 0.58], 0.046, bronze)
      for (let j = 0; j < 7; j++) {
        const f = j / 7,
          g = (j + 1) / 7
        beam(
          [x + k * 6.86 * f, k * (j % 2 ? 3.35 + 3.82 * f : 6.12 + 1.05 * f), z + side * 0.58],
          [x + k * 6.86 * g, k * (j % 2 ? 6.12 + 1.05 * g : 3.35 + 3.82 * g), z + side * 0.58],
          0.084,
          bronze,
        )
      }
    }
    box(x, k * 6, z, 1.42, k * 3.9, 0.76, timber)
    box(x - 1.32, k * 5.42, z, 2.36, 1.22, 1.25, deep)
    for (let n = 0; n < 4; n++) box(x - 2 + n * 0.31, k * 5.42, z, 0.15, 0.85, 1.28, amber, night)
    box(x, k * 8.1, z, 1.89, 0.32, 1.63, red)
    box(x, k * 7.87, z, 1.71, 0.16, 1.51, ice, true)
    box(x + 6.84 * k, 7.14 * k, z, 0.55, 0.42, 1.45, dark)
    for (const side of sides) disc(x + 6.84 * k, 7.14 * k, z + 0.66 * side, 0.168, 0.55, glow, true)
    merge()
    for (const i of sides) {
      beam([0, 0, i * 0.4], [0, -1.55, i * 0.4], 0.036, deep)
      beam([0, -1.55, i * 0.4], [i * 0.71, -1.9, i * 0.4], 0.04, dark)
    }
    box(0, -2.29, 0, 1.59, 0.88, 1.05, red)
    for (const s of sides) box(s * 0.61, -2.29, 0, 0.125, 0.9, 1.08, amber, night)
    hoists.push(merge(x + 6.84 * k, 7.14 * k, z))
  }
  // Bronze gates at the old eastern battery.
  // Rebuild the cladding from active collision footprints so that removing
  // a ruin for a sightline never leaves a floating cap behind.
  for (const { kind, x, z, w, d, h } of sites) {
    if (kind !== 'crate' || x < 30 + setback) continue
    const levels = Math.ceil(h / 0.58)
    box(x, h - 0.12, z, w + 0.13, 0.19, d + 0.13, deep)
    for (let j = 0; j < levels; j++) {
      const step = (h - 0.26) / levels
      box(x, (j + 0.5) * step, z, w + 0.053, step - 0.023, d + 0.05, j % 2 ? stone : deep)
    }
    for (const s of sides) {
      box(x + s * (w / 2 - 0.23), h * 0.45, z, 0.31, h * 0.89, d + 0.12, bronze)
      box(x + s * (w / 2 - 0.23), h * 0.46, z, 0.05, h * 0.7, d + 0.15, ice, night)
      box(x, h - 0.23, z + s * (d / 2 + 0.041), w, 0.033, 0.049, night ? glow : bronze, night)
      box(x, h * 0.55, z + s * (d / 2 + 0.046), 0.49, 0.49, 0.042, bronze, false, 0, PI / 4)
      box(x, h * 0.55, z + s * (d / 2 + 0.072), 0.27, 0.27, 0.031, night ? ice : jade, night, 0, PI / 4)
    }
  }
  merge()

  // A broken colonnade marks the unplayable cliff beyond the fortress.
  for (let j = 0; j < 12; j++) {
    const z = -21 + j * 6.7,
      x = extent + 0.91 + 1.22 * abs(sin(j * 2.49)),
      h = 2.08 + (j % 5) * 1.35
    disc(x, 0.41, z, 0.91, 0.82, deep)
    disc(x, h / 2, z, 0.57, h, stone)
    for (let k = 0; k < 5; k++)
      disc(x, h * (0.21 + k * 0.19), z, 0.66, 0.12, k === 4 ? ice : bronze, k === 4 && night)
    disc(x, h + 0.12, z, 0.77, 0.24, deep)
    if (j % 3 === 1) lantern(x, h + 0.62, z, 0.33)
  }
  merge()

  // A suspended astronomical instrument frames the eastern approach.
  const wheels: T.Group[] = []
  for (const [x, z, r] of [
    [54.8 + setback, -5.5, 2.8],
    [57.4 + setback, 46.35, 1.91],
  ]) {
    for (const s of sides) {
      const px = x + s * r * 0.85
      box(px, r * 0.55 + 0.78, z, 0.34, r * 1.1 + 1.56, 0.49, deep)
      box(px, 0.21, z, 0.98, 0.42, 0.85, stone)
      box(px, r * 0.65, z, 0.52, 0.13, 0.58, bronze)
      box(px, r * 0.79 + 1.35, z, 0.4, 0.15, 0.51, ice, true)
    }
    hoop(x, r + 2.58, z, r, 0.16, bronze)
    hoop(x, r + 2.58, z, r * 0.924, 0.038, ice, true)
    for (let j = 0; j < 32; j++) {
      const a = (j * PI) / 16
      box(
        x + r * sin(a),
        r + 2.58 + r * cos(a),
        z,
        0.087,
        j % 4 === 0 ? 0.39 : 0.21,
        0.41,
        j % 4 === 0 ? jade : bronze,
        false,
        0,
        -a,
      )
    }
    merge()
    hoop(0, 0, 0, r * 0.81, 0.12, deep, false, 0.43, 0.21)
    hoop(0, 0, 0, r * 0.72, 0.041, glow, true, 1, -1.2)
    hoop(0, 0, 0, r * 0.58, 0.078, bronze, false, 1.18, 0.13)
    beam([-0.41 * r, -0.73 * r, 0], [0.41 * r, 0.73 * r, 0], 0.064, bronze)
    add(new T.SphereGeometry(0.24 * r, 16, 10), night ? ice : jade, true)
    hoop(0, 0, 0, r * 0.295, 0.042, amber, true)
    wheels.push(merge(x, r + 2.58, z))
  }
  cube.dispose()
  pole.dispose()
  return (time: number, reduced: boolean, player?: T.Vector3) => {
    if (player) target.value.set(player.x, player.y + 1, player.z)
    const t = reduced ? 0 : time
    for (const [i, mast] of sails.entries()) {
      mast.rotation.z = sin(t * 1.3 + i * PI) * 0.027
    }
    for (const load of hoists) load.rotation.z = sin(t * 1.47 + load.position.z) * 0.072
    for (const wheel of wheels) wheel.rotation.y = t * 0.57
  }
}
