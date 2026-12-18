import * as T from 'three/webgpu'
import { inlay } from './city-companions.ts'
import type { CityGame } from './city-game.ts'
const { sin, cos, PI, hypot } = Math
const { clamp, smoothstep } = T.MathUtils

type Lane = { x: number; z: number; run: number; r: number; north?: boolean; speed: number }
// Rounded paths occupy clear pavements only. Keep the front of the shops,
// street fights, bridge railings and the player's takeoff zones free.
const west = { x: -12.93, z: 2.63, run: 8.26, r: 1.04, speed: 1.12 }
const south = { x: 0, z: 22.37, run: 5.54, r: 2.39, speed: 1.23, north: true }
const east = { x: 39.68, z: 17.64, run: 9.47, r: 0.49, speed: 0.98 }
const ink = 0x201c2c,
  skin = 0xe3a784,
  brass = 0xffbf62
function walker(night: boolean, style: number) {
  const seller = style === 1
  const root = new T.Group(),
    body = new T.Group(),
    art = inlay(body)
  const cloth = (night ? [0x484389, 0x29626a, 0x683359] : [0x327773, 0x705040, 0xc65e52])[style]
  const trim = (night ? [0x6ceaff, 0xffbf54, 0xff63cf] : [0xe7bd80, 0xf0b36c, 0xfce0a6])[style]
  const fabric = (night ? [0x5748b4, 0x236691, 0x863373] : [0xe45942, 0xbb8646, 0xf9be76])[style]
  function taper(
    color: number,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    h: number,
    deep: number,
    angle = 0,
  ) {
    art.add(new T.CylinderGeometry(a, b, h, 12).scale(1, 1, deep).rotateZ(angle).translate(x, y, z), color)
  }
  // Layered coat, binding, sash and a knot. The overcoat conceals the leg hinges.
  taper(cloth, 0, 0.639, 0, 0.143, 0.236, 0.5, 0.79)
  taper(trim, 0, 0.405, 0, 0.235, 0.239, 0.026, 0.8, 0)
  taper(cloth, 0, 1.043, 0, 0.215, 0.144, 0.411, 0.76)
  taper(ink, 0, 0.9, 0, 0.165, 0.17, 0.091, 0.85)
  art.box(trim, -0.072, 0.9, 0.13, 0.074, 0.064, 0.033, night)
  for (const k of [-1, 1])
    art.add(
      new T.BoxGeometry(0.042, 0.226, 0.024).rotateZ(-k * 0.67).translate(k * 0.052, 1.153, 0.149),
      trim,
    )
  art.disc(skin, 0, 1.268, 0, 0.078, 0.147)
  art.oval(skin, 0, 1.437, 0.01, 0.131, 0.171, 0.137)
  art.oval(ink, 0, 1.485, -0.032, 0.152, 0.159, 0.15)
  art.oval(ink, 0, 1.596, -0.102, 0.09, 0.09, 0.09)
  art.disc(trim, 0, 1.599, -0.098, 0.092, 0.025, night)
  for (const k of [-1, 1]) art.oval(ink, k * 0.055, 1.444, 0.139, 0.009, 0.014, 0.007)
  if (night) {
    art.oval(ink, 0, 1.45, 0.084, 0.157, 0.071, 0.095)
    art.box(trim, 0, 1.449, 0.18, 0.191, 0.021, 0.008, true)
  }
  // Near hand holds the pole. The other sleeve swings with the step.
  taper(cloth, 0.245, 1.086, 0.02, 0.094, 0.101, 0.329, 0.94, 0.24)
  art.add(new T.CylinderGeometry(0.057, 0.088, 0.255, 9).rotateX(0.95).translate(0.277, 1.016, 0.131), cloth)
  art.oval(skin, 0.276, 1.09, 0.227, 0.055, 0.061, 0.063)
  if (!seller) {
    art.disc(ink, 0.276, 1.482, 0.23, 0.017, 1.01)
    art.disc(brass, 0.276, 0.978, 0.23, 0.034, 0.08, true)
    // Individual silk gores, narrow ribs and a bias-cut hem.
    const n = 16
    for (let j = 0; j < n; j++) {
      const a = (2 * PI * j) / n,
        b = (2 * PI * (j + 1)) / n
      const x = 0.276,
        y = 1.838,
        z = 0.23,
        r = 0.713
      const l: [number, number, number] = [x + r * cos(a), y, z + r * sin(a)]
      const q: [number, number, number] = [x + r * cos(b), y, z + r * sin(b)]
      const peak: [number, number, number] = [x, 2.113, z]
      art.facet(j % 2 ? fabric : new T.Color(fabric).multiplyScalar(0.76).getHex(), l, q, peak)
      art.facet(trim, l, [x + r * cos(a + 0.017), y + 0.005, z + r * sin(a + 0.017)], peak, night)
      art.facet(trim, l, q, [q[0], y - 0.021, q[2]], true)
      art.facet(trim, l, [q[0], y - 0.021, q[2]], [l[0], y - 0.021, l[2]], true)
      if (j % 2 === 0) {
        art.oval(trim, l[0], y - 0.034, l[2], 0.018, 0.046, 0.018, true)
        art.oval(trim, x + r * 0.78 * cos(a), 1.904, z + r * 0.78 * sin(a), 0.031, 0.016, 0.031, true)
      }
    }
    art.disc(ink, 0.276, 2.13, 0.23, 0.05, 0.074)
    art.disc(trim, 0.276, 2.159, 0.23, 0.056, 0.019, true)
  } else {
    // Straw hat and a shoulder pole with two suspended produce baskets.
    taper(fabric, 0, 1.647, 0, 0.056, 0.367, 0.203, 1)
    art.disc(trim, 0, 1.546, 0, 0.368, 0.021, night)
    art.box(ink, 0.248, 1.286, 0, 0.066, 0.055, 1.334)
    art.disc(ink, 0.276, 1.174, 0.232, 0.018, 0.226)
    for (const k of [-1, 1]) {
      const z = 0.583 * k
      for (const s of [-1, 1])
        art.add(
          new T.CylinderGeometry(0.01, 0.01, 0.51, 6)
            .rotateZ(s * 0.33)
            .translate(0.248 + s * 0.083, 1.037, z),
          ink,
        )
      taper(fabric, 0.248, 0.7, z, 0.202, 0.154, 0.219, 1)
      art.disc(trim, 0.248, 0.805, z, 0.205, 0.026, night)
      art.disc(ink, 0.248, 0.614, z, 0.168, 0.023)
      for (let j = 0; j < 6; j++) {
        const a = (PI * j) / 3
        art.oval(
          k < 0 ? 0x82b34a : 0xff9b36,
          0.248 + 0.109 * cos(a),
          0.837,
          z + 0.109 * sin(a),
          0.052,
          0.062,
          0.052,
          night,
        )
      }
    }
  }
  art.bake()
  const sleeve = new T.Group(),
    arm = inlay(sleeve)
  arm.add(new T.CylinderGeometry(0.091, 0.12, 0.426, 10).translate(0, -0.175, 0), cloth)
  arm.disc(trim, 0, -0.368, 0, 0.121, 0.031)
  arm.oval(skin, 0, -0.418, 0, 0.052, 0.079, 0.058)
  arm.bake()
  sleeve.position.set(-0.213, 1.199, 0)
  sleeve.rotation.z = -0.17
  body.add(sleeve)
  root.add(body)
  const legs = [-1, 1].map((side) => {
    const leg = new T.Group(),
      shoe = inlay(leg)
    shoe.add(new T.CylinderGeometry(0.087, 0.064, 0.506, 10).translate(0, -0.245, 0), ink)
    shoe.disc(cloth, 0, -0.394, 0, 0.077, 0.058)
    shoe.oval(ink, 0, -0.524, 0.046, 0.073, 0.062, 0.127)
    shoe.oval(trim, 0, -0.563, 0.046, 0.075, 0.022, 0.128)
    shoe.bake()
    leg.position.set(side * 0.092, 0.583, 0)
    root.add(leg)
    return leg
  })
  // Two rigid batches for the torso & lights, one per limb.
  return { root, body, legs, sleeve }
}

export function strollers(scene: T.Scene, game: CityGame) {
  function onLane(lane: Lane, phase: number, style: number) {
    const { x, z, run, r, north, speed } = lane
    const versions = [walker(false, style), walker(true, style)]
    for (const { root } of versions) scene.add(root)
    let shift = 0
    return (t: number, dt: number, reduced: boolean) => {
      const { night, player: p } = game
      versions[+!night].root.visible = false
      const { root, body, legs, sleeve } = versions[+night]
      const half = run + PI * r,
        length = t * speed + phase * 2 * half
      const d = length % half,
        sign = length % (2 * half) < half ? 1 : -1
      const turn = Math.max(0, d - run) / r
      const u = sign * (Math.min(d, run) - run / 2 + r * sin(turn)),
        v = -sign * r * cos(turn)
      let px = x + (north ? v : u),
        pz = z + (north ? u : v)
      const dx = px - p.position.x,
        dz = pz - p.position.z,
        range = hypot(dx, dz)
      root.visible = range < 17
      if (!root.visible) {
        shift = 0
        return
      }
      // Step away laterally on approach. The lane margins limit displacement
      // near stalls and bridge heads. Never collide with a moving player.
      const side = north ? dx : dz
      const signAway = Math.abs(side) < 0.1 ? Math.sign(v) || 1 : Math.sign(side)
      const avoid = signAway * (1 - smoothstep(range, 0.4, 2.3)) * 1.1
      shift += (avoid - shift) * (1 - Math.exp(-dt * 12))
      const across = clamp(v + shift, -r - 0.285, r + 0.285)
      if (north) px = x + across
      else pz = z + across
      const vx = px - p.position.x,
        vz = pz - p.position.z
      const along = vx * sin(game.yaw) + vz * cos(game.yaw),
        cross = vx * cos(game.yaw) - vz * sin(game.yaw)
      if (
        p.position.y < 2.1 &&
        along > -0.43 &&
        along < (game.lens === 'C' ? 4.65 : 2.48) &&
        Math.abs(cross) < 0.78
      ) {
        root.visible = false
        return
      }
      // Only the body needs a dynamic shadow in the distance.
      for (const limb of [sleeve, ...legs]) limb.children[0].castShadow = range < 8
      root.position.set(px, 0, pz)
      root.rotation.y = north
        ? Math.atan2(sign * sin(turn), sign * cos(turn))
        : Math.atan2(sign * cos(turn), sign * sin(turn))
      const stride = reduced ? 0 : length * 5.93
      const swing = sin(stride)
      body.position.y = -0.035 * swing * swing
      body.rotation.y = swing * 0.065
      body.rotation.z = reduced ? 0 : 0.029 * cos(stride)
      sleeve.rotation.x = -swing * 0.312
      legs[0].rotation.x = swing * 0.417
      legs[1].rotation.x = -swing * 0.417
      for (const [j, leg] of legs.entries()) {
        leg.position.y =
          0.583 + body.position.y + (reduced ? 0 : 0.051 * Math.max(0, (j ? 1 : -1) * cos(stride)))
      }
    }
  }
  const people = [
    onLane(west, 0.19, 0),
    onLane(west, 0.69, 1),
    onLane(south, 0.14, 1),
    onLane(south, 0.64, 2),
    onLane(east, 0.26, 2),
  ]
  let clock = 0,
    previous = 0
  return (reduced: boolean) => {
    const dt = Math.max(0, game.time - previous)
    previous = game.time
    if (!reduced) clock += dt
    people.forEach((tick) => tick(clock, dt, reduced))
  }
}
