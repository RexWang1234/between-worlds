import * as T from 'three/webgpu'
import { attribute } from 'three/tsl'
import type { CityRunner } from './city-motion.ts'

const { PI } = Math
const { smoothstep, lerp } = T.MathUtils
const ink = 0x10243a,
  gilt = 0xffc36b,
  bone = 0xfff0cb,
  jade = 0x53d6b1,
  lacquer = 0xa12f1c
const alloy = 0x7487a0,
  ceramic = 0xe7f3ff,
  signal = 0xff5227,
  ice = 0x51ffff
type Station = [x: number, y: number, z: number, width: number]

// Both costumes use the same swept feather, worked in jade or die-cast
// ceramic. All fittings on one joint share a draw, including their lights.
// Model the trim in centimetres then bake back to the rig's metre scale.
class Fittings {
  private points: number[] = []
  private colors: number[] = []
  private light: number[] = []

  add(g: T.BufferGeometry, tint: number, glow = 0) {
    const c = new T.Color(tint),
      p = g.getAttribute('position')
    for (let i = 0; i < (g.index?.count ?? p.count); i++) {
      const j = g.index?.getX(i) ?? i
      this.points.push(0.01 * p.getX(j), 0.01 * p.getY(j), 0.01 * p.getZ(j))
      this.colors.push(c.r, c.g, c.b)
      this.light.push(glow)
    }
  }
  feather(tint: number, path: Station[], relief: number, glow = 0) {
    const vertices: number[] = [],
      triangles: number[] = []
    path.forEach(([x, y, z, width], i) => {
      const a = path[Math.max(i - 1, 0)],
        b = path[Math.min(i + 1, path.length - 1)]
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        scale = width / Math.hypot(dx, dy)
      vertices.push(
        x - dy * scale,
        y + dx * scale,
        z,
        x,
        y,
        z - relief * Math.min(1, width),
        x + dy * scale,
        y - dx * scale,
        z,
      )
      if (!i) return
      for (let j = 0; j < 2; j++) {
        const k = 3 * i + j
        triangles.push(k - 3, k - 2, k, k, k - 2, k + 1)
      }
    })
    const geo = new T.BufferGeometry().setIndex(triangles)
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    this.add(geo, tint, glow)
  }
  stud(tint: number, x: number, y: number, z: number, r: number, glow = 0) {
    this.add(new T.OctahedronGeometry(r).scale(1, 1.29, 0.68).translate(x, y, z), tint, glow)
  }
  mount(parent: T.Object3D, material: T.Material, name: string) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('glow', new T.Float32BufferAttribute(this.light, 1))
    g.computeVertexNormals()
    const m = new T.Mesh(g, material)
    m.name = name
    m.castShadow = true
    parent.add(m)
    return m
  }
}

// Colour the existing simulated cloth in rest space, so the embroidered
// peaks and the two edges of the sash stay fixed through a turn.
function silk(joints: T.Object3D[], tech: boolean) {
  const cloth = (joint: T.Object3D) =>
    joint.children.find(
      (n): n is T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> =>
        n instanceof T.Mesh && n.geometry.getAttribute('position').usage === T.DynamicDrawUsage,
    )
  const ribbon = cloth(joints[2].parent!)
  if (ribbon) {
    const c = ribbon.geometry.getAttribute('color'),
      v = new T.Color()
    for (let i = 0; i < c.count; i++) {
      const row = Math.floor(i / 6),
        column = i % 6
      const trim = column === 0 || column === 5
      const color = tech
        ? trim
          ? 0xcbffff
          : row > 24
            ? 0x3963ff
            : 0x13cbd8
        : row === 26 || row === 28
          ? gilt
          : row >= 29
            ? lacquer
            : trim
              ? 0xe19e40
              : bone
      v.set(color)
      c.setXYZ(i, v.r, v.g, v.b)
    }
    if (tech) ribbon.material.emissiveIntensity = 0.41
  }
  if (tech) return
  const coat = cloth(joints[0])
  if (!coat) return
  const c = coat.geometry.getAttribute('color')
  const dark = new T.Color(0x172e43),
    dye = new T.Color(0x25817c),
    color = new T.Color()
  // The first 27 x 45 grid in heroes.coat is silk, the rest is seam piping.
  for (let row = 0; row < 27; row++)
    for (let j = 0; j < 45; j++) {
      const k = row * 45 + j
      const border = Math.abs(((j + 2) % 8) - 4)
      const shade = 0.72 + c.getY(k) * 3.6
      color.copy(dark).lerp(dye, smoothstep(row, 1, 20))
      if (row === 0 || row === 2 || j === 0 || j === 44) color.set(gilt)
      else if (row === 4 + border) color.set(0x6acaac)
      else if (row === 7 + border && border === 4) color.set(gilt)
      color.multiplyScalar(shade)
      c.setXYZ(k, color.r, color.g, color.b)
    }
}

function swordsman(root: T.Group, joints: T.Object3D[], metal: T.Material) {
  const crown = new Fittings()
  crown.add(new T.TorusGeometry(4.9, 0.72, 5, 16).rotateX(0.43).translate(0, 13, -11), gilt, 0.3)
  for (const s of [-1, 1]) {
    crown.feather(
      gilt,
      [
        [0, 12, -13, 0.3],
        [5 * s, 15, -13.5, 1.8],
        [8 * s, 17, -14, 0.88],
        [10 * s, 20, -14, 0],
      ],
      0.6,
      0.25,
    )
    crown.stud(jade, 5 * s, 15, -14.4, 1.1, 0.32)
  }
  crown.mount(joints[2], metal, 'Jade hairpin')
  const tail = root.getObjectByName('Ponytail')
  if (tail) {
    const ties = new Fittings()
    for (const s of [-1, 1]) {
      ties.feather(
        0xe3381d,
        [
          [0, 0, 0, 0.8],
          [4 * s, 4, -6, 1.6],
          [7 * s, 1, -15, 1.35],
          [9 * s, -7, -21, 1.3],
          [13 * s, -12, -26, 0],
        ],
        0.42,
        0.18,
      )
      ties.stud(gilt, 5.4 * s, 3, -10, 1, 0.42)
    }
    ties.mount(tail, metal, 'Silk knot')
  }
  // A single shoulder guard leaves the sword arm free. The lower gilt
  // borders of the overlapping scales catch light during the backswing.
  const guard = new Fittings()
  for (let i = 0; i < 3; i++) {
    const r = 11 - i * 0.27,
      y = 1 - i * 4.1
    guard.add(
      new T.CylinderGeometry(7 + i, r, 6, 14, 1, false, -0.53, PI + 1.06)
        .scale(1, 1, 1.12)
        .translate(0, y, 0),
      i === 0 ? 0x337573 : ink,
    )
    guard.add(
      new T.CylinderGeometry(r - 0.33, r + 0.2, 1.18, 14, 1, true, -0.53, PI + 1.06)
        .scale(1, 1, 1.12)
        .translate(0, y - 2.83, 0),
      gilt,
      0.19,
    )
  }
  guard.stud(gilt, 4.6, 0, -10, 2.9, 0.17)
  guard.stud(jade, 4.6, 0, -11.3, 1.88, 0.39)
  guard.mount(joints[12], metal, 'Lamellar shoulder')
  const pin = new Fittings()
  for (const s of [-1, 1]) {
    pin.feather(
      gilt,
      [
        [0, 27, -13, 0.55],
        [7 * s, 32, -14, 1.44],
        [12 * s, 36, -11.8, 1.2],
        [16 * s, 43, -9, 0.12],
      ],
      0.52,
      0.24,
    )
    pin.feather(
      jade,
      [
        [0, 21, -12, 0.25],
        [5 * s, 25, -12.6, 0.95],
        [10 * s, 29, -11.9, 0],
      ],
      0.44,
      0.13,
    )
  }
  pin.add(new T.TorusGeometry(4.4, 0.72, 6, 18).translate(0, 31, -14), gilt, 0.23)
  pin.stud(jade, 0, 31, -14.3, 3.3, 0.4)
  pin.mount(joints[2].parent!, metal, 'Jade wing clasp')
  return (_p: CityRunner, _reduced: boolean) => {}
}

function courier(joints: T.Object3D[], metal: T.Material) {
  const ear = new Fittings()
  const vanes = [-1, 1].map((s, i) => {
    ear.feather(
      signal,
      [
        [11 * s, -1, -1, 1],
        [13 * s, 2, -11, 2],
        [15 * s, 8, -19, 0],
      ],
      1,
      0.23,
    )
    ear.feather(
      ice,
      [
        [12 * s, -2, -1, 0.52],
        [14 * s, 0, -11, 0.71],
        [16 * s, 4, -18, 0],
      ],
      0.5,
      0.75,
    )
    ear.add(new T.TorusGeometry(3.3, 0.59, 5, 10).rotateY(PI / 2).translate(s * 13.8, -0.9, -0.7), ice, 0.87)
    const boot = new Fittings()
    boot.add(new T.CylinderGeometry(4.5, 3.45, 8, 8).translate(0, 0.4, -8), ink)
    boot.add(new T.CylinderGeometry(3.4, 3.7, 1.7, 8).translate(0, -3.75, -8), ceramic)
    boot.add(new T.CylinderGeometry(3, 2.35, 1.7, 8).translate(0, -5.1, -8), ice, 0.94)
    boot.feather(
      signal,
      [
        [0, -3, -10, 1.4],
        [2 * s, 1, -12.6, 2.1],
        [5 * s, 6, -11, 0],
      ],
      0.73,
      0.19,
    )
    boot.mount(joints[i ? 11 : 5], metal, 'Heel engine')

    // The two exhaust vanes use one shared hinge per side. The rear
    // chamfer is also visible looking down on a sprint from behind.
    const wing = new Fittings()
    wing.add(new T.CylinderGeometry(5.6, 4.5, 6, 8).rotateX(PI / 2), ink)
    wing.add(new T.TorusGeometry(3.75, 0.63, 6, 10).translate(0, 0, -3.1), ice, 0.8)
    wing.stud(ceramic, 0, 0, -3.4, 2.4)
    wing.feather(
      ink,
      [
        [1, 1, 0, 2.8],
        [9, 6, -3, 5.1],
        [18, 11, -8, 4.2],
        [29, 16, -15, 0.27],
      ],
      3,
    )
    wing.feather(
      ceramic,
      [
        [2, 3, -1, 1],
        [9, 8, -5.9, 2.85],
        [18, 13, -10.4, 2.3],
        [29, 16, -15, 0],
      ],
      1.22,
      0.18,
    )
    wing.feather(
      signal,
      [
        [5, 6, -6.5, 0.16],
        [11, 9, -8.45, 1.58],
        [17, 12, -11.8, 1.58],
        [26, 15, -14.65, 0],
      ],
      0.69,
      0.16,
    )
    wing.feather(
      ice,
      [
        [3, -1, -3.4, 0.16],
        [11, 3.4, -6.1, 1.07],
        [20, 8.8, -11, 0.79],
        [27, 14, -14.8, 0],
      ],
      0.71,
      0.79,
    )
    wing.feather(
      alloy,
      [
        [0, -3, 0, 2],
        [7, -4, -5, 3.15],
        [21, -2, -12, 0.14],
      ],
      1.7,
      0.14,
    )
    wing.feather(
      ice,
      [
        [2, -4, -4, 0.28],
        [8, -5, -7.25, 0.95],
        [20, -2, -12, 0],
      ],
      0.4,
      0.71,
    )
    const vane = wing.mount(joints[2].parent!, metal, 'Pulse vane')
    vane.position.set(0.092 * s, 0.353, -0.141)
    return { vane, s }
  })
  const headset = ear.mount(joints[2], metal, 'Vector headset')
  return (p: CityRunner, reduced: boolean) => {
    const roll = reduced ? 0 : smoothstep(p.roll, 0, 0.2) * (1 - smoothstep(p.roll, 0.72, 1))
    const air = p.grounded
      ? 0
      : smoothstep(p.airtime, 0, 0.19) * smoothstep(p.position.y - p.shadowHeight, 0, 0.62)
    const deploy = reduced ? 0 : Math.max(air, p.floatWeight, p.grindWeight, p.skimWeight)
    headset.scale.setScalar(1 - 0.42 * roll)
    for (const { vane, s } of vanes) {
      vane.rotation.z = s * lerp(0.11, -0.49, deploy)
      vane.rotation.y = s * lerp(0.15, -0.11, deploy)
      vane.position.z = -0.141 + 0.056 * roll
      vane.scale.set(s * (0.86 + 0.84 * deploy) * (1 - 0.89 * roll), 1 - 0.76 * roll, 1 - 0.87 * roll)
    }
  }
}

export function cityCostume(root: T.Group, joints: T.Object3D[], tech: boolean) {
  const metal = new T.MeshStandardNodeMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.34,
    metalness: 0.27,
  })
  metal.emissiveNode = attribute('color', 'vec3').mul(attribute('glow', 'float'))
  silk(joints, tech)
  return tech ? courier(joints, metal) : swordsman(root, joints, metal)
}
