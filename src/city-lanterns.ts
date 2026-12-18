import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sites } from './city-map.ts'
import type { CityRunner } from './city-motion.ts'

// The kick point and the hanging sign move with the same south-facing
// shop front in both cities. Neither sits on a collision surface.
const anchors = sites
  .filter((s) => s.kind === 'house' && (s.names[0] === '灵兽铺' || s.names[0] === '百草堂'))
  .map((site) => ({
    site,
    x: site.x + 0.7,
    y: 2.42,
    z: site.z + site.d / 2 + 1.14,
  }))
export function findLantern(p: CityRunner) {
  if (p.grounded || p.diving || p.dash >= 0) return
  const { x, y, z } = p.position
  for (const a of anchors) {
    // A tucked leg can spring from the lower rim just before the apex.
    // Reject the far side of the wall and jumps from above the eaves.
    if (y < a.y - 1.4 || y > a.y + 0.44 || z < a.site.z + a.site.d / 2) continue
    if ((a.x - x) ** 2 + (a.z - z) ** 2 <= 1.1 ** 2) return a
  }
}

const { sin, cos, PI } = Math
function sign(night: boolean) {
  const solid: T.BufferGeometry[] = [],
    lit: T.BufferGeometry[] = []
  const dark = night ? 0x102238 : 0x421b16,
    metal = night ? 0x7394b6 : 0xe5a94e
  const light = night ? 0x45fffe : 0xffe7a8
  function add(shape: T.BufferGeometry, tint: number, bright = false) {
    const g = shape.index ? shape.toNonIndexed() : shape
    const c = new T.Color(tint)
    const rgb = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    if (bright) lit.push(g)
    else solid.push(g)
    return g
  }
  function bar(start: number[], end: number[], r: number, tint: number, bright = false) {
    const a = new T.Vector3().fromArray(start),
      b = new T.Vector3().fromArray(end)
    const d = b.clone().sub(a)
    const orientation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())
    const shape = new T.CylinderGeometry(r, r, d.length(), 8).applyQuaternion(orientation)
    add(shape.translate(...a.lerp(b, 0.5).toArray()), tint, bright)
  }
  // Diagonal bracket from the second post. Its brace sits well above
  // the ground, leaving the door, shop plaque and pedestrian route open.
  add(new T.BoxGeometry(0.19, 0.63, 0.27).translate(1.27, 0.21, -1.46), dark)
  bar([1.27, 0.45, -1.46], [-0.16, 0.45, 0.18], 0.058, dark)
  bar([1.27, -0.05, -1.46], [0.48, 0.45, -0.55], 0.041, metal)
  for (const f of [0.07, 0.12, 0.4, 0.85, 0.95, 1.05]) {
    const at = (t: number) => [1.27 * (1 - t), 0.45, -1.46 * (1 - t)]
    bar(at(f), at(f + 0.024), 0.068, metal)
  }
  bar([0, 0.24, 0], [0, 0.52, 0], 0.028, metal)
  add(new T.OctahedronGeometry(0.081).translate(0, 0.54, 0), light, true)

  if (night) {
    bar([1.21, 0.47, -1.48], [-0.18, 0.47, 0.12], 0.013, light, true)
    add(new T.CylinderGeometry(0.333, 0.333, 0.142, 6).rotateX(PI / 2), dark)
    for (const s of [-1, 1]) {
      add(new T.TorusGeometry(0.324, 0.02, 5, 6).rotateZ(PI / 6).translate(0, 0, 0.076 * s), light, true)
      add(new T.TorusGeometry(0.245, 0.007, 4, 6).rotateZ(PI / 6).translate(0, 0, 0.077 * s), 0x397fcb, true)
      for (let i = -1; i <= 1; i++) {
        const x = (0.34 + 0.06 * i) * s
        bar([x, -0.12, -0.02], [x + 0.072 * s, 0.097, -0.02], 0.017, i === 0 ? 0xff3482 : 0xffac58, true)
      }
    }
  } else {
    // Alternating dyed panels bow between the fine gold ribs. The red
    // darkens at both caps while the centre is lit through the cloth.
    const profile = [
      [0.105, -0.24],
      [0.212, -0.205],
      [0.278, -0.111],
      [0.295, 0],
      [0.278, 0.111],
      [0.212, 0.205],
      [0.105, 0.24],
    ]
    for (let j = 0; j < 12; j++) {
      const angle = (j * PI) / 6
      const arc = new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        3,
        angle,
        PI / 6,
      )
      const cloth = add(arc, j % 2 ? 0xf33214 : 0xff5524, true)
      const c = cloth.getAttribute('color')
      const p = cloth.getAttribute('position')
      for (let i = 0; i < c.count; i++) {
        const falloff = 1 - (p.getY(i) / 0.34) ** 2
        c.setXYZ(i, c.getX(i) * falloff, c.getY(i) * falloff, c.getZ(i) * falloff)
      }
      const curve = new T.CatmullRomCurve3(
        profile.map(([r, y]) => new T.Vector3(r * sin(angle), y, r * cos(angle))),
      )
      add(new T.TubeGeometry(curve, 8, 0.006, 4), metal)
    }
    for (const s of [-1, 1]) {
      add(new T.CylinderGeometry(0.138, 0.136, 0.055, 12).translate(0, s * 0.25, 0), dark)
      add(new T.TorusGeometry(0.138, 0.013, 6, 12).rotateX(PI / 2).translate(0, s * 0.244, 0), light, true)
    }
    add(new T.OctahedronGeometry(0.061).translate(0, -0.316, 0), metal)
    add(new T.CylinderGeometry(0.024, 0.046, 0.083, 9).translate(0, -0.36, 0), 0xb12616)
  }
  // The same ascending chevrons mark a usable lamp from either side.
  for (const s of [-1, 1]) {
    const z = (night ? 0.084 : 0.282) * s
    if (!night)
      add(new T.CylinderGeometry(0.198, 0.198, 0.036, 12).rotateX(PI / 2).translate(0, 0, z), 0x412019)
    for (const y of [-0.052, 0.044])
      for (const dir of [-1, 1])
        bar([0, y + 0.068, z + 0.025 * s], [dir * 0.118, y - 0.024, z + 0.025 * s], 0.022, light, true)
  }
  const frame = new T.Mesh(
    mergeGeometries(solid),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.54, metalness: night ? 0.36 : 0.11 }),
  )
  frame.castShadow = true
  frame.add(new T.Mesh(mergeGeometries(lit), new T.MeshBasicMaterial({ vertexColors: true })))
  return frame
}

export function lanterns(scene: T.Scene, night: boolean) {
  const model = sign(night)
  for (const { site, x, y, z } of anchors) {
    const shop = scene.children.find(
      (n) => n instanceof T.Group && n.position.x === site.x && n.position.z === site.z,
    )
    const mount = shop ?? scene
    const lamp = model.clone()
    lamp.name = night ? '磁灯' : '跳灯'
    lamp.position.set(x, y, z).sub(mount.position)
    mount.add(lamp)
  }
}
