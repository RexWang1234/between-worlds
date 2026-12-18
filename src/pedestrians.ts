import * as T from 'three/webgpu'
import { attribute, smoothstep, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { floorPoint } from './region-view.ts'
import { sites, type Area } from './world.ts'

type Style = 'porter' | 'reader' | 'parasol' | 'child'
type Point = [number, number]
type XYZ = [number, number, number]
type Path = { region: 'market' | 'marsh'; style: Style; from: Point; to: Point; delay: number; pace: number }
const { PI, sin, cos } = Math
const tau = PI * 2
const ink = 0x23202a,
  hair = 0x231927,
  hide = 0x694032,
  paper = 0xf4dab1,
  bronze = 0xbe904a
const day = { porter: 0x38656a, reader: 0x526887, parasol: 0x9f3456, child: 0xcc7030 }
const night = { porter: 0x536372, reader: 0x314160, parasol: 0x713672, child: 0x29636f }
const diode = { porter: 0xffad34, reader: 0x39e7ff, parasol: 0xff5da5, child: 0x63ffc6 }
const vertical = new T.Vector3(0, 1, 0)

// The background characters carry their occupations in silhouette. Reuse
// each traveller's three meshes on the side streets and at the ferry.
function costume(style: Style, future: boolean) {
  const pieces: T.BufferGeometry[] = []
  const fabric = future ? night[style] : day[style]
  const edging = future ? diode[style] : bronze
  const skin = style === 'porter' ? 0xbb794f : 0xe6ab82
  const light = future ? 1.1 : 0
  function paint(geo: T.BufferGeometry, tint: number, glow = 0) {
    const shade = new T.Color(tint)
    const n = geo.getAttribute('position').count
    const rgb = new T.BufferAttribute(new Float32Array(n * 3), 3)
    for (let i = 0; i < n; i++) rgb.setXYZ(i, shade.r, shade.g, shade.b)
    geo.setAttribute('weave', rgb)
    geo.setAttribute('power', new T.BufferAttribute(new Float32Array(n).fill(glow), 1))
    pieces.push(geo)
  }
  function oval(tint: number, at: XYZ, size: XYZ, glow = 0) {
    paint(new T.SphereGeometry(1, 9, 6).scale(...size).translate(...at), tint, glow)
  }
  function taper(tint: number, a: XYZ, b: XYZ, r: number, s = r, glow = 0) {
    const mid = new T.Vector3(...a),
      dir = new T.Vector3(...b).sub(mid)
    mid.addScaledVector(dir, 0.5)
    const g = new T.CylinderGeometry(s, r, dir.length(), 10)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vertical, dir.normalize()))
    paint(g.translate(mid.x, mid.y, mid.z), tint, glow)
  }
  function box(tint: number, at: XYZ, size: XYZ, lean = 0, glow = 0) {
    paint(new T.BoxGeometry(...size).rotateX(lean).translate(...at), tint, glow)
  }
  function robe(tint: number, rings: Point[]) {
    paint(
      new T.LatheGeometry(
        rings.map(([r, y]) => new T.Vector2(r, y)),
        14,
      ).scale(1, 1, 0.79),
      tint,
    )
  }
  const porter = style === 'porter',
    parasol = style === 'parasol',
    child = style === 'child'
  const longCoat = !future && (parasol || style === 'reader')
  const waist = porter ? 0.194 : 0.153
  const hems = longCoat ? 0.32 : future ? 0.74 : 0.635
  robe(fabric, [
    [0.02, hems],
    [0.292, hems],
    [waist, 0.926],
    [0.202, 1.225],
    [0.224, 1.291],
    [0.064, 1.36],
  ])
  robe(future ? ink : paper, [
    [0.292, hems + 0.004],
    [0.287, hems + 0.034],
  ])
  robe(future ? ink : hide, [
    [waist + 0.026, 0.89],
    [waist + 0.019, 0.994],
  ])
  box(edging, [0, 0.948, waist * 0.85], [0.108, 0.069, 0.022], 0, light)
  if (future) {
    taper(ink, [0, 1.272, 0], [0, 1.374, 0], 0.172, 0.158)
    box(edging, [0, 1.132, 0.154], [0.018, 0.24, 0.014], 0, light)
    box(ink, [0, 1.51, 0.122], [0.204, 0.068, 0.053])
    box(edging, [0, 1.519, 0.154], [0.17, 0.015, 0.016], 0, light)
  } else {
    taper(paper, [0.098, 1.348, 0.079], [-0.123, 1.076, 0.11], 0.034, 0.022)
    taper(paper, [-0.093, 1.332, 0.099], [0.043, 1.236, 0.145], 0.032, 0.019)
    oval(hair, [0, 1.687, -0.04], [0.087, 0.089, 0.079])
  }
  taper(skin, [0, 1.295, 0], [0, 1.451, 0], 0.065)
  oval(hair, [0, 1.54, -0.016], [0.146, 0.167, 0.151])
  oval(skin, [0, 1.48, 0.033], [0.122, 0.143, 0.118])
  oval(hair, [0, 1.61, 0.056], [0.123, 0.067, 0.09])
  if (parasol) oval(hair, [0, 1.378, -0.121], [0.105, 0.288, 0.08])
  for (const side of [-1, 1]) {
    oval(ink, [side * 0.046, 1.499, 0.142], [0.012, 0.015, 0.008])
    if (future) oval(edging, [side * 0.136, 1.509, 0.012], [0.025, 0.057, 0.054], light)
    const shoulder: XYZ = [side * 0.201, 1.265, 0]
    const elbow: XYZ = [side * 0.268, 1.009, 0.062]
    let hand: XYZ = [side * 0.216, 0.843, 0.103]
    if (style === 'reader') hand = [side * 0.163, 1.133, 0.298]
    if (parasol && side === 1) hand = [0.276, 1.112, 0.178]
    if (porter && side === -1) hand = [-0.159, 1.313, 0.279]
    if (child && side === -1) hand = [-0.291, 1.094, 0.211]
    oval(fabric, shoulder, [0.102, 0.089, 0.102])
    taper(fabric, shoulder, elbow, 0.102, 0.077)
    oval(fabric, elbow, [0.082, 0.082, 0.082])
    taper(fabric, elbow, hand, 0.083, longCoat ? 0.111 : 0.062)
    oval(future ? ink : skin, hand, [0.056, 0.067, 0.058])
  }
  if (parasol) {
    // Offset the canopy so the topknot and the handle remain visible.
    taper(future ? ink : bronze, [0.266, 1.034, 0.223], [0.369, 1.934, -0.313], 0.016)
    taper(fabric, [0.369, 1.78, -0.313], [0.369, 1.951, -0.313], 0.495, 0.051)
    for (let i = 0; i < 10; i++) {
      const a = (tau * i) / 10
      taper(
        future ? edging : paper,
        [0.369, 1.967, -0.313],
        [0.369 + 0.489 * sin(a), 1.783, -0.313 + 0.489 * cos(a)],
        0.012,
        0.007,
        light * 0.58,
      )
    }
    oval(edging, [0.369, 1.96, -0.313], [0.048, 0.049, 0.048], light)
  } else if (porter) {
    taper(future ? ink : hide, [-0.153, 1.324, 0.712], [-0.153, 1.324, -0.747], 0.028)
    for (const s of [-1, 1]) {
      for (const x of [-0.135, 0.135])
        taper(future ? ink : hide, [-0.153, 1.33, 0.628 * s], [-0.153 + x, 0.696, 0.628 * s], 0.011)
      if (future) {
        box(ink, [-0.153, 0.57, 0.628 * s], [0.314, 0.28, 0.35])
        box(edging, [-0.153, 0.617, 0.628 * s], [0.32, 0.037, 0.355], 0, light)
      } else {
        taper(0xb77d46, [-0.153, 0.462, 0.628 * s], [-0.153, 0.709, 0.628 * s], 0.118, 0.186)
        taper(hide, [-0.153, 0.651, 0.628 * s], [-0.153, 0.679, 0.628 * s], 0.18, 0.184)
        for (let i = 0; i < 6; i++) {
          const a = (i * tau) / 6
          oval(
            i % 2 ? 0xf49029 : 0xec652b,
            [-0.153 + 0.108 * sin(a), 0.708, 0.628 * s + 0.108 * cos(a)],
            [0.057, 0.059, 0.057],
          )
        }
        oval(0xffad5b, [-0.153, 0.76, 0.628 * s], [0.074, 0.073, 0.074])
      }
    }
    if (!future) taper(0xcc9855, [0, 1.604, 0], [0, 1.804, 0], 0.354, 0.024)
  } else if (child) {
    // A festival pinwheel becomes a four-bladed signal beacon.
    taper(hide, [-0.291, 1.037, 0.208], [-0.336, 1.597, 0.323], 0.013)
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2
      taper(
        i % 2 ? edging : 0xe4472a,
        [-0.336, 1.597, 0.323],
        [-0.336 + 0.154 * cos(a), 1.597 + 0.154 * sin(a), 0.323],
        0.067,
        0.006,
        light * 0.67,
      )
    }
    oval(0xd94029, [0, 1.34, 0], [0.183, 0.068, 0.164])
  } else {
    box(ink, [0, 1.159, 0.298], [0.341, 0.044, 0.226], -0.49)
    box(future ? edging : paper, [0, 1.182, 0.285], [0.315, 0.022, 0.206], -0.49, light * 0.7)
    for (let i = 0; i < 3; i++) box(future ? ink : hide, [0, 1.031 + 0.08 * i, -0.228], [0.345, 0.071, 0.23])
    taper(edging, [0.12, 0.895, -0.218], [0.12, 1.252, -0.218], 0.013, 0.013, light)
  }
  const body = mergeGeometries(pieces)
  pieces.length = 0
  taper(ink, [0, 0, 0], [0, -0.399, 0.027], 0.099, 0.069)
  taper(ink, [0, -0.366, 0.027], [0, -0.715, -0.019], 0.067, 0.046)
  taper(future ? edging : hide, [0, -0.568, 0.002], [0, -0.6, 0], 0.063, 0.066, light * 0.57)
  oval(ink, [0, -0.716, 0.039], [0.067, 0.064, 0.139])
  return { body, leg: mergeGeometries(pieces) }
}

const lanes: Path[] = [
  { region: 'market', style: 'reader', from: [199, 461], to: [515, 488], delay: 0.65, pace: 0.86 },
  { region: 'market', style: 'child', from: [599, 472], to: [1018, 479], delay: 0.12, pace: 1.5 },
  { region: 'market', style: 'porter', from: [1034, 505], to: [1443, 477], delay: 0.28, pace: 1.09 },
  { region: 'market', style: 'parasol', from: [425, 619], to: [672, 642], delay: 0.56, pace: 0.86 },
  { region: 'market', style: 'porter', from: [-1087, 491], to: [-655, 494], delay: 0.72, pace: 1.13 },
  { region: 'market', style: 'parasol', from: [-582, 506], to: [-91, 485], delay: 0.2, pace: 1.02 },
  { region: 'market', style: 'child', from: [1707, 501], to: [2136, 471], delay: 0.83, pace: 1.44 },
  { region: 'market', style: 'reader', from: [2219, 478], to: [2665, 494], delay: 0.05, pace: 1.03 },
  { region: 'marsh', style: 'porter', from: [419, 554], to: [776, 543], delay: 0.63, pace: 1.08 },
  { region: 'marsh', style: 'parasol', from: [935, 463], to: [1307, 438], delay: 0.25, pace: 0.94 },
]

export function pedestrians(scene: T.Scene) {
  const cloth = new T.MeshStandardNodeMaterial({ roughness: 0.72 })
  const tint = attribute('weave', 'vec3')
  cloth.colorNode = tint
  cloth.emissiveNode = tint.mul(attribute('power', 'float'))
  const shade = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x1b101b })
  shade.opacityNode = smoothstep(0.036, 0.48, uv().sub(0.5).length()).oneMinus().mul(0.54)
  const pad = new T.PlaneGeometry(0.92, 0.68).rotateX(-PI * 0.5)
  const wardrobe = new Map<Style, ReturnType<typeof costume>[]>()
  const people = lanes.map(({ region, style, from, to, delay, pace }) => {
    if (!wardrobe.has(style)) wardrobe.set(style, [costume(style, false), costume(style, true)])
    const set = wardrobe.get(style)!
    const root = new T.Group()
    root.visible = false
    const scale = style === 'child' ? 0.671 : style === 'porter' ? 0.923 : 0.88
    root.scale.setScalar(scale)
    const joint = (part: 'body' | 'leg') => {
      const limb = new T.Group()
      for (const variant of set) {
        const mesh = new T.Mesh(variant[part], cloth)
        mesh.castShadow = mesh.receiveShadow = true
        limb.add(mesh)
      }
      return limb
    }
    const body = joint('body'),
      left = joint('leg'),
      right = joint('leg')
    const limbs = [body, left, right]
    const shadow = new T.Mesh(pad, shade)
    shadow.position.y = 0.009
    root.add(body, left, right, shadow)
    scene.add(root)

    // Two lanes with semicircular turns. The turn radius is measured
    // in the same world units as the stride, even on the extended streets.
    const a = floorPoint(...from).multiplyScalar(sites[region].scale)
    const b = floorPoint(...to).multiplyScalar(sites[region].scale)
    const axis = b.clone().sub(a).normalize()
    const side = new T.Vector3(axis.z, 0, -axis.x)
    const angle = Math.atan2(axis.x, axis.z)
    const radius = 0.36
    const straight = a.distanceTo(b)
    const half = straight + PI * radius
    const length = 2 * half
    const cycles = Math.round(length / (1.181 * scale))
    return (area: Area, future: boolean, time: number, reduced: boolean, lit: boolean) => {
      root.visible = region === area && (region !== 'marsh' || (lit && future))
      if (!root.visible) return
      for (const limb of limbs) {
        limb.children[0].visible = !future
        limb.children[1].visible = future
      }
      const u = (delay + (reduced ? 0 : (time * pace) / length)) % 1
      const sign = u < 0.5 ? 1 : -1
      const along = (u * length) % half
      const turn = Math.max(0, along - straight) / radius
      root.position
        .copy(sign === 1 ? a : b)
        .addScaledVector(axis, sign * (Math.min(along, straight) + radius * sin(turn)))
        .addScaledVector(side, sign * radius * cos(turn))
      root.rotation.y = angle - turn + (sign === 1 ? 0 : PI)
      const sweep = reduced ? 0 : sin(tau * cycles * u)
      const step = 0.362 * sweep
      // Support height from the rotated boot's ellipsoid keeps the sole
      // on the ground even at the extremes of a step.
      const sole = 0.716 * cos(step) + Math.hypot(0.064 * cos(step), 0.139 * sin(step))
      body.position.y = sole - 0.78
      body.rotation.y = 0.055 * sweep
      left.position.set(0.102, sole + 0.039 * sin(step), 0)
      right.position.set(-0.102, sole - 0.039 * sin(step), 0)
      left.rotation.x = step
      right.rotation.x = -step
      // The forward foot plants while the trailing heel leaves the street.
      const lift = reduced ? 0 : Math.cos(tau * cycles * u)
      left.position.y += 0.083 * Math.max(0, -lift)
      right.position.y += 0.083 * Math.max(0, lift)
    }
  })
  return (area: Area, future: boolean, time: number, reduced: boolean, lit: boolean) => {
    for (const update of people) update(area, future, time, reduced, lit)
  }
}
