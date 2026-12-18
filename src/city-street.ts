import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { arenaDeck } from './city-inlay'
import { extent, sites, top } from './city-map'
const { PI, sin, cos } = Math

// Batch fixed street furniture in world space. Gate lintels and near walls
// are separate so the camera can remove just the part blocking a landing.
export function street(scene: T.Scene, night: boolean) {
  const walls: T.Group[] = []
  const lamps: T.Vector3[] = []
  const solids: T.BufferGeometry[] = [],
    lit: T.BufferGeometry[] = []
  const base = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    metalness: night ? 0.38 : 0.08,
  })
  const light = new T.MeshBasicMaterial({ vertexColors: true })
  function finish(separate = false) {
    const group = new T.Group()
    for (const batch of [solids, lit]) {
      if (!batch.length) continue
      const mesh = new T.Mesh(mergeGeometries(batch), batch === lit ? light : base)
      mesh.castShadow = mesh.receiveShadow = batch === solids
      group.add(mesh)
      for (const geo of batch) geo.dispose()
      batch.length = 0
    }
    if (separate) walls.push(group)
    scene.add(group)
    return group
  }
  function item(g: T.BufferGeometry, x: number, y: number, z: number, color: number, glow = false) {
    const c = new T.Color(color),
      arr = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < arr.length; i += 3) c.toArray(arr, i)
    g.setAttribute('color', new T.BufferAttribute(arr, 3))
    ;(glow ? lit : solids).push(g.translate(x, y, z))
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    l = false,
    rx = 0,
    ry = 0,
  ) {
    item(new T.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry), x, y, z, c, l)
  }
  const gold = night ? 0xc59964 : 0xd69a48,
    ink = night ? 0x132638 : 0x393e45,
    red = night ? 0x762448 : 0xa02e20,
    tile = night ? 0x344b5d : 0x445859,
    stone = night ? 0x283846 : 0xad9782,
    beam = night ? 0x1c2d40 : 0x673220,
    lightA = night ? 0x3af6fa : 0xffdf8b,
    lightB = night ? 0xff3476 : 0xff5426
  function lantern(x: number, y: number, z: number, r = 0.2) {
    lamps.push(new T.Vector3(x, y, z))
    if (night) {
      box(x, y, z, r * 1.32, r * 2.9, r * 1.32, lightB, true)
      box(x, y, z, r * 1.45, r * 0.24, r * 1.45, ink)
    } else {
      const g = new T.SphereGeometry(r, 14, 12).scale(1, 1.24, 1)
      item(g, x, y, z, lightB, true)
      const pts = g.attributes.position
      for (let i = 0; i < pts.count; i++) {
        const t = (pts.getY(i) - y) / (r * 1.24)
        const tint = new T.Color(0xff8534).lerp(new T.Color(0x971c16), Math.abs(t) ** 1.4)
        g.attributes.color.setXYZ(i, tint.r, tint.g, tint.b)
      }
      for (const j of [-1.12, -0.84, -0.45, 0, 0.45, 0.84, 1.12]) {
        const a = r * (0.025 + Math.sqrt(1 - (j / 1.24) ** 2))
        item(
          new T.CylinderGeometry(a, a, r * (Math.abs(j) > 1 ? 0.12 : 0.036), 14),
          x,
          y + r * j,
          z,
          Math.abs(j) > 1 ? ink : 0xbe4923,
        )
      }
    }
    for (const i of [-1, 1]) box(x, y + i * r * 1.28, z, r * 0.9, r * 0.27, r * 0.9, gold)
    box(x, y - 1.96 * r, z, 0.057, 1.1 * r, 0.057, lightA, true)
  }
  function bridgeLamp(x: number, deck: number, z: number) {
    // The transition into the street is framed by matching sentinel lights.
    const y = deck + 1.47
    box(x, deck + 0.9, z, 0.14, 0.45, 0.14, night ? ink : red)
    for (const dy of [0.87, 1.04]) box(x, deck + dy, z, 0.24, 0.048, 0.24, gold)
    lantern(x, y, z, night ? 0.254 : 0.284)
    box(x, y - 0.42, z, 0.49, 0.068, 0.49, ink)
    box(x, y - 0.374, z, 0.41, 0.041, 0.41, gold)
    if (night) {
      for (const side of [-1, 1]) {
        box(x + side * 0.226, y, z, 0.074, 0.85, 0.46, ink)
        box(x + side * 0.225, y, z, 0.029, 0.61, 0.48, lightA, true)
        for (let i = 0; i < 3; i++) box(x, y + 0.081 * i - 0.242, z + side * 0.181, 0.368, 0.038, 0.042, ink)
        box(x, y + 0.247, z + side * 0.18, 0.252, 0.039, 0.03, 0xffddbe, true)
      }
      box(x, y + 0.42, z, 0.57, 0.093, 0.5, ink)
      box(x, y + 0.471, z, 0.43, 0.023, 0.35, lightA, true)
    } else {
      item(new T.CylinderGeometry(0.21, 0.32, 0.13, 12), x, y + 0.37, z, gold)
      for (let i = 0; i < 8; i++) {
        const a = (i * PI) / 4
        const dx = cos(a),
          dz = sin(a)
        // Faceted upturned eaves, lifted tips and finial.
        box(x + dx * 0.208, y + 0.428, z + dz * 0.208, 0.315, 0.064, 0.158, tile, false, -0.266, PI / 2 - a)
        box(x + dx * 0.341, y + 0.399, z + dz * 0.341, 0.062, 0.041, 0.059, gold)
      }
      item(new T.CylinderGeometry(0.14, 0.374, 0.17, 8, 1, false, PI / 8), x, y + 0.501, z, ink)
      item(new T.SphereGeometry(0.084, 7, 5).scale(1, 1.48, 1), x, y + 0.653, z, gold)
    }
  }
  // The arena's sight lines are intentionally clear across both main streets.
  box(0, 0.065, 0, 10, 0.13, 10, ink)
  box(0, 0.155, 0, 9.94, 0.055, 9.94, night ? tile : beam)
  arenaDeck(scene, night)
  for (const side of [-1, 1]) {
    box(0, 0.157, side * 4.981, 10, 0.066, 0.038, gold)
    box(side * 4.981, 0.157, 0, 0.038, 0.066, 10, gold)
  }
  for (const s of sites) {
    const { x, z, h, w, d } = s
    if (s.kind === 'bridge') {
      for (let j = 0; j < 32; j++) {
        const zz = z - d / 2 + ((j + 0.5) * d) / 32,
          y = top(s, x, zz)
        const a = Math.atan((8 * s.rise * (zz - z)) / (d * d))
        box(
          x,
          y - 0.177,
          zz,
          w,
          0.27,
          0.249 / cos(a),
          night ? (j % 4 ? tile : ink) : j % 2 ? 0xb27c50 : 0x976243,
          false,
          a,
        )
        for (const side of [-1, 1]) {
          const xx = x + side * (w * 0.5 - 0.07)
          box(xx, y - 0.03, zz, 0.23, 0.26, 0.27 / cos(a), beam, false, a)
          box(xx, y + 0.57, zz, 0.11, 0.115, 0.26 / cos(a), night ? lightA : red, night, a)
          box(xx, y + 0.24, zz, 0.065, 0.06, 0.26 / cos(a), gold, false, a)
          if (w >= 5 && j % 4 !== 0 && j !== 31) {
            box(xx, y + 0.404, zz, 0.034, 0.232, 0.035, night ? tile : red)
            if (j % 4 === 2)
              item(
                new T.BoxGeometry(0.071, 0.18, 0.18).rotateX(PI / 4),
                xx,
                y + 0.402,
                zz,
                night ? lightB : gold,
                night,
              )
          }
          if (j % 4 === 0 || j === 31) {
            const end = j === 0 || j === 31
            box(xx, y + 0.35, zz, 0.175, 0.88, 0.175, red)
            box(xx, y + 0.79, zz, 0.21, 0.075, 0.21, gold)
            box(xx, y + 0.66, zz, 0.2, 0.044, 0.204, ink)
            box(xx, y + 0.05, zz, 0.22, 0.093, 0.212, gold)
            if (!end)
              item(
                new T.SphereGeometry(0.105, 5, 3).scale(1, 1.26, 1),
                xx,
                y + 0.89,
                zz,
                night ? lightA : ink,
                night,
              )
            if (end) {
              if (w >= 5) bridgeLamp(xx, y, zz)
              else lantern(xx, y + 1.16, zz, 0.235)
            }
          }
        }
      }
    }
  }
  finish()
  for (const s of sites) {
    const { x, z, h, w } = s
    if (s.kind === 'rail') {
      box(x, h - 0.086, z, w, 0.17, 0.2, beam)
      box(x, h + 0.012, z, w, 0.036, 0.115, lightA, true)
      for (let j = -1; j <= 1; j++) {
        const xx = x + j * (w / 2 - 0.1)
        box(xx, h * 0.5 - 0.07, z, 0.115, h, 0.115, tile)
        box(xx, h - 0.15, z, 0.205, 0.21, 0.275, gold)
        box(xx, h - 0.32, z, 0.138, 0.055, 0.138, lightB, true)
      }
      finish(true)
    }
  }
  // Brass feet and top bars for both the silk standards and the LED panels.
  for (const x of [-39, 39])
    for (const side of [-1, 1]) {
      const u = x + 7.49 * side
      const xx = u + side * 0.7,
        zz = -4.9 + 0.33
      box(xx, 2.2, zz, 0.09, 4.4, 0.09, beam)
      box(xx, 0.105, zz, 0.52, 0.21, 0.52, ink)
      box(xx, 0.29, zz, 0.32, 0.16, 0.32, gold)
      box(xx, 4.45, zz, 0.17, 0.21, 0.17, night ? lightA : gold, night)
      box(u, 4.26, -4.9, 1.82, 0.068, 0.081, night ? lightA : gold, night, 0, -side * 0.44)
      if (night) box(u, 1.08, -4.9, 1.42, 0.06, 0.079, lightB, true, 0, -side * 0.44)
    }
  // Light strings cross the side lanes, leaving the central bridge open.
  for (const side of [-1, 1]) {
    for (const z of [9, -27]) {
      for (let i = 0; i <= 18; i++) {
        const x = side * (3.8 + i * 1.25),
          y = 5.5 - 1.9 * sin((PI * i) / 18)
        if (i % 18 === 0) box(x, 2.83, z, 0.14, 5.66, 0.14, beam)
        if (i < 18) {
          const dy = 5.5 - 1.9 * sin((PI * (i + 1)) / 18) - y
          item(
            new T.BoxGeometry(1.28, 0.033, 0.033).rotateZ(Math.atan2(dy, 1.25 * side)),
            x + 0.625 * side,
            y + dy / 2,
            z,
            ink,
          )
        }
        if (i % 2 === 1) lantern(x, y - 0.29, z, 0.18)
      }
    }
  }
  finish()
  for (const s of sites.filter((s) => s.kind === 'wall')) {
    const { x, z, w, d, h } = s,
      across = w > d
    box(x, h * 0.47, z, w, 0.94 * h, d, stone)
    for (const y of [0.27, h - 0.44, h - 0.2])
      box(x, y, z, w + 0.09, 0.145, d + 0.09, y === h - 0.44 ? red : tile)
    const n = Math.round(Math.max(w, d) / 1.6)
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5,
        xx = x + (across ? t * w : 0),
        zz = z + (across ? 0 : t * d)
      box(xx, h - 0.03, zz, across ? 0.94 : 1.08, 0.4, across ? 1.08 : 0.94, tile)
      if (night || i % 4 === 0)
        box(xx, h - 0.25, zz, across ? 0.95 : 1.21, 0.07, across ? 1.21 : 0.95, night ? lightA : gold, night)
    }
    finish(true)
  }
  for (const [gx, gz, angle] of [
    [0, -29.42, 0],
    [0, 29.42, 0],
    [-29.42, 0, PI / 2],
    [29.42, 0, PI / 2],
  ]) {
    const z = 0
    const transform = (obj: T.Group) => {
      obj.position.set(gx, 0, gz)
      obj.rotation.y = angle
      obj.updateMatrix()
    }
    const start = lamps.length
    for (const side of [-1, 1]) {
      box(side * 3.26, 2.67, z, 0.72, 5.34, 1.5, red)
      for (const y of [0.35, 3.45, 4.3]) box(side * 3.26, y, z, 0.89, 0.37, 1.7, gold)
      lantern(side * 2.57, 3.21, z, 0.34)
    }
    const arch = finish()
    transform(arch)
    for (let i = start; i < lamps.length; i++) lamps[i].applyMatrix4(arch.matrix)
    box(0, 4.41, z, 8, 0.69, 1.58, beam)
    box(0, 4.73, z, 8.86, 0.13, 2.23, night ? lightB : red, night)
    for (let j = -12; j <= 12; j++) {
      const lift = 0.6 * Math.pow(Math.abs(j / 12), 4)
      for (const t of [-1, 1])
        box(j * 0.383, 5.21 + lift, z + t * 0.76, 0.38, 0.195, 1.85, tile, false, 0.49 * t)
      box(j * 0.383, 5.65 + lift, z, 0.39, 0.13, 0.21, gold, night)
    }
    transform(finish(true))
  }
  box(0, -0.135, 37, 7, 0.3, 14.2, ink)
  for (const i of [-1, 1]) {
    box(3.36 * i, 1.69, 36.99, 0.67, 3.74, 14.1, beam)
    for (let j = 0; j < 12; j++) {
      box(2.94 * i, 1.67, 30.6 + j, 0.25, 3.5, 0.23, tile)
      box(2.8 * i, 1.67, 30.6 + j, 0.06, 3.32, 0.077, j % 3 ? gold : lightA, true)
      box(i * 0.97, 0.027, 30.6 + j, 1.2, 0.013, 0.11, j % 2 ? lightA : lightB, true, 0, -i * 0.43)
    }
  }
  for (let j = 0; j < 4; j++)
    item(
      new T.TorusGeometry(2.88 - 0.17 * j, 0.049, 6, 56),
      0,
      1.45,
      40 + j * 0.78,
      j % 2 ? lightA : lightB,
      true,
    )
  finish()
  // A low moat gives the expanded city's perimeter a visible end.
  const apron = new T.Mesh(
    new T.PlaneGeometry(240, 240).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ color: night ? 0x0d1a30 : 0x52746c }),
  )
  apron.position.y = -1.82
  scene.add(apron)
  for (const side of [-1, 1]) {
    box(extent * side, -1, 0, 0.21, 2.36, extent * 2, tile)
    box(0, -1, side * extent, extent * 2, 2.36, 0.21, tile)
    box(3.25 * side, -1, 37, 0.36, 2.17, 14, tile)
    for (let j = 0; j < 20; j++) {
      const k = j * 4.15 + 2.1
      for (const t of [-1, 1]) {
        box((extent + 2.3) * side, -0.95, k * t, 1, 0.77, 3.58, ink)
        box(k * t, -0.95, (extent + 2.3) * side, 3.58, 0.77, 1, ink)
        box((extent + 2.3) * side, -0.57, k * t, 0.095, 0.02, 3.42, night ? lightA : stone, night)
        box((extent - 0.09) * side, 0.28, k * t, 0.23, 0.81, 0.23, beam)
        box(k * t, 0.28, (extent - 0.09) * side, 0.23, 0.81, 0.23, beam)
        box((extent - 0.09) * side, 0.7, k * t, 0.25, 0.09, 0.25, night ? lightA : gold, night)
        box(k * t, 0.7, (extent - 0.09) * side, 0.25, 0.09, 0.25, night ? lightA : gold, night)
        box((extent - 0.09) * side, 0.47, k * t, 0.06, 0.073, 4.15, night ? lightB : red, night)
        box(k * t, 0.47, (extent - 0.09) * side, 4.15, 0.073, 0.06, night ? lightB : red, night)
        box(k * t, -0.57, (extent + 2.3) * side, 3.42, 0.02, 0.095, night ? lightA : stone, night)
      }
    }
  }
  finish()
  // Soft halos centred on emissive lantern cores, with no full-screen bloom.
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = 96
  const ctx = sprite.getContext('2d')!,
    glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  glow.addColorStop(0, '#ffffffff')
  glow.addColorStop(0.16, '#ffffffaa')
  glow.addColorStop(0.42, '#ffffff34')
  glow.addColorStop(1, '#ffffff00')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 96, 96)
  const halos = new T.SpriteMaterial({
    map: new T.CanvasTexture(sprite),
    color: night ? 0xff3671 : 0xff8b26,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: night ? 0.81 : 0.58,
  })
  for (const pos of lamps) {
    const bulb = new T.Sprite(halos)
    bulb.position.copy(pos)
    bulb.scale.setScalar(night ? 2.42 : 1.72)
    scene.add(bulb)
  }
  return walls
}
