import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const { PI } = Math
export type Finish = [day: number, night: number, light?: number]
export function enamel(part: T.BufferGeometry, [day, night, light = 0]: Finish) {
  const geo = part.index ? part.toNonIndexed() : part
  geo.deleteAttribute('uv')
  const count = geo.getAttribute('position').count
  for (const [name, hex] of [
    ['dayTint', day],
    ['nightTint', night],
  ] as const) {
    const c = new T.Color(hex)
    const rgb = new T.BufferAttribute(new Float32Array(3 * count), 3)
    for (let i = 0; i < count; i++) rgb.setXYZ(i, c.r, c.g, c.b)
    geo.setAttribute(name, rgb)
  }
  geo.setAttribute('lamp', new T.BufferAttribute(new Float32Array(count).fill(light), 1))
  return geo
}

export function spun(finish: Finish, ...profile: [number, number][]) {
  return enamel(
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      12,
    ),
    finish,
  )
}
export function jewel(finish: Finish, x: number, y: number, z: number, w: number, h: number, d: number) {
  return enamel(new T.OctahedronGeometry(1).scale(w, h, d).translate(x, y, z), finish)
}

export function plate(finish: Finish, depth: number, ...points: [number, number][]) {
  const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  return enamel(
    new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2),
    finish,
  )
}

export function pebble(f: Finish, x: number, y: number, z: number, w: number, h: number, d: number) {
  return enamel(new T.SphereGeometry(1, 10, 7).scale(w, h, d).translate(x, y, z), f)
}
export function ring(f: Finish, r: number, t: number, x = 0, y = 0, z = 0, sweep = 2 * PI) {
  return enamel(new T.TorusGeometry(r, t, 5, Math.ceil((14 * sweep) / PI), sweep).translate(x, y, z), f)
}
export function stalk(f: Finish, r: number, ...path: [number, number, number][]) {
  const curve = new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(x, y, z)))
  return enamel(new T.TubeGeometry(curve, path.length * 2, r, 4, false), f)
}
export function body(material: T.Material) {
  const root = new T.Group()
  function part(pieces: T.BufferGeometry[], parent: T.Object3D = root) {
    const mesh = new T.Mesh(mergeGeometries(pieces), material)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }
  function sides<T>(build: (side: T.Group, sign: number) => T) {
    return [-1, 1].map((sign) => {
      const side = new T.Group()
      side.scale.x = sign
      root.add(side)
      return build(side, sign)
    })
  }
  return { root, part, sides }
}

export type Motion = {
  time: number
  future: boolean
  wind: number
  strike: number
  reaction: number
  wingFold: number
  enraged: boolean
  lunging: number
  chase: boolean
  lift: number
  landing: number
  recoil: number
  lateral: number
}
export type Species = { root: T.Group; pose: (m: Motion) => void }
