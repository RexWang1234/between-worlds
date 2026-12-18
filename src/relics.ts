import * as T from 'three/webgpu'
import { attribute, mix, smoothstep, uniform, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { azimuth, pitch } from './bridge.ts'
import { enamel, jewel, plate, spun, type Finish } from './creatures.ts'
import { sites, type Area } from './world.ts'

const { PI, sin, cos } = Math
const tau = PI * 2
const dark: Finish = [0x261824, 0x121a30]
const stone: Finish = [0x4d5457, 0x263a57]
const rim: Finish = [0x9c9480, 0x7387a7]
const cinnabar: Finish = [0x8e2b17, 0x382967]
const copper: Finish = [0xbc7335, 0x57668a]
const brass: Finish = [0xf4bc51, 0xadcaeb]
const amber: Finish = [0xffc14d, 0xff9c45, 1.24]
const light: Finish = [0xfff2bc, 0xa2faff, 1.24]
const azurite: Finish = [0x2978d6, 0x3768f5, 1.08]
const sky: Finish = [0x52d9ff, 0x20dfff, 1.3]
const water: Finish = [0x118882, 0x008da0, 0.34]
const mint: Finish = [0x38ffc3, 0x2dffb0, 0.84]
const hot: Finish = [0xffad46, 0xff4361, 0.9]
const gold: Finish = [0xffbd3e, 0xffdf7b, 1.1]
const chalk: Finish = [0xfffcda, 0xcfecff, 1.4]

function block(f: Finish, w: number, h: number, d: number, x: number, y: number, z: number) {
  return enamel(new T.BoxGeometry(w, h, d).translate(x, y, z), f)
}
function halo(f: Finish, r: number, width: number, y: number, start = 0, sweep = tau) {
  return enamel(
    new T.RingGeometry(r - width, r, Math.max(3, Math.ceil(sweep * 7)), 1, start, sweep)
      .rotateX(-PI / 2)
      .translate(0, y, 0),
    f,
  )
}
function filament(f: Finish, r: number, ...points: [number, number, number][]) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  return enamel(new T.TubeGeometry(curve, points.length * 2, r, 5, false), f)
}
function radial(n: number, build: (i: number) => T.BufferGeometry) {
  return Array.from({ length: n }, (_, i) => build(i).rotateY((i * tau) / n))
}

export function relics(scene: T.Scene) {
  const night = uniform(0)
  const metal = new T.MeshStandardNodeMaterial({ metalness: 0.24, roughness: 0.48, side: T.DoubleSide })
  const pigment = mix(attribute('dayTint', 'vec3'), attribute('nightTint', 'vec3'), night)
  metal.colorNode = pigment
  metal.emissiveNode = pigment.mul(attribute('lamp', 'float'))
  const root = new T.Group()
  root.name = 'Relics'
  scene.add(root)
  function piece(parent: T.Object3D, geos: T.BufferGeometry[], cast = true) {
    const mesh = new T.Mesh(mergeGeometries(geos), metal)
    mesh.castShadow = cast
    parent.add(mesh)
    return mesh
  }

  // Soft contact shadows stay visible even when a landmark is outside the
  // player's small directional shadow frustum. Glow planes face the camera.
  const quad = new T.PlaneGeometry(1, 1)
  const radialDistance = uv().sub(0.5).length()
  function haze(parent: T.Object3D, y: number, size: number, tint: number, shadow = false) {
    const mat = new T.MeshBasicNodeMaterial({
      color: tint,
      transparent: true,
      depthWrite: false,
      blending: shadow ? T.NormalBlending : T.AdditiveBlending,
    })
    const alpha = uniform(shadow ? 0.68 : 0.6)
    mat.opacityNode = smoothstep(shadow ? 0.125 : 0.015, 0.5, radialDistance)
      .oneMinus()
      .pow(shadow ? 1 : 2)
      .mul(alpha)
    const mesh = new T.Mesh(quad, mat)
    mesh.scale.setScalar(size)
    mesh.position.y = y
    mesh.rotation.x = shadow ? -PI / 2 : -pitch
    mesh.renderOrder = 1
    parent.add(mesh)
    return { mesh, alpha }
  }
  function place(name: string, size: number, yaw = 0) {
    const g = new T.Group()
    g.name = name
    g.rotation.y = azimuth + yaw
    g.visible = false
    root.add(g)
    if (size) haze(g, 0.018, size, 0x1a1020, true)
    return g
  }
  function motes(parent: T.Object3D, f: Finish, radius: number, height: number) {
    const dust = piece(
      parent,
      radial(9, (i) => {
        const s = 0.012 + 0.013 * (0.5 + 0.5 * cos(13.7 * i))
        return jewel(f, 0, (height * ((i * 7) % 9)) / 9, radius * (0.82 + 0.18 * cos(i * 2)), s, s * 2.5, s)
      }),
      false,
    )
    return dust
  }

  // A real hollow chest and a hinged lid. The hasp, ribs and clasp travel
  // with the lid, leaving a dark interior after the loot has been taken.
  const chest = place('cache', 1.85, -0.27)
  const caseParts = [
    block(dark, 1.02, 0.095, 0.62, 0, 0.075, 0),
    block(dark, 0.96, 0.045, 0.54, 0, 0.17, 0),
    block(copper, 1.045, 0.052, 0.65, 0, 0.133, 0),
  ]
  const cover = [
    block(cinnabar, 1.02, 0.137, 0.61, 0, 0.075, 0.31),
    block(dark, 1.055, 0.038, 0.66, 0, 0.018, 0.31),
    block(brass, 1.045, 0.033, 0.643, 0, 0.055, 0.31),
    block(copper, 0.185, 0.176, 0.046, 0, -0.023, 0.656),
    block(brass, 0.141, 0.13, 0.052, 0, -0.026, 0.662),
    jewel(hot, 0, -0.023, 0.698, 0.045, 0.058, 0.022),
    block(cinnabar, 0.94, 0.025, 0.55, 0, -0.005, 0.31),
    halo(copper, 0.138, 0.025, -0.024).translate(0, 0, 0.31),
    jewel(brass, 0, -0.026, 0.31, 0.064, 0.024, 0.093),
  ]
  for (const sign of [-1, 1]) {
    caseParts.push(
      block(brass, 1.055, 0.04, 0.06, 0, 0.446, 0.295 * sign),
      block(brass, 0.067, 0.04, 0.53, 0.494 * sign, 0.446, 0),
      block(dark, 0.913, 0.255, 0.027, 0, 0.3, 0.247 * sign),
      block(dark, 0.028, 0.254, 0.51, 0.449 * sign, 0.3, 0),
      block(cinnabar, 1, 0.273, 0.052, 0, 0.29, 0.284 * sign),
      block(cinnabar, 0.055, 0.295, 0.586, 0.486 * sign, 0.29, 0),
      ...[-1, 1].map((side) => block(brass, 0.072, 0.31, 0.077, sign * 0.337, 0.286, 0.285 * side)),
      block(copper, 0.035, 0.3, 0.644, sign * 0.484, 0.289, 0),
      block(dark, 0.102, 0.247, 0.028, sign * 0.336, 0.298, 0.318),
      jewel(brass, sign * 0.336, 0.296, 0.335, 0.036, 0.055, 0.018),
    )
    cover.push(
      block(brass, 0.079, 0.188, 0.636, sign * 0.337, 0.096, 0.31),
      block(copper, 0.928, 0.014, 0.028, 0, -0.02, 0.31 + 0.253 * sign),
      block(copper, 0.028, 0.014, 0.493, 0.449 * sign, -0.02, 0.31),
    )
  }
  piece(chest, caseParts)
  const lid = new T.Group()
  chest.add(lid)
  lid.position.set(0, 0.47, -0.31)
  piece(lid, cover)
  const crown = piece(lid, [
    plate(
      cinnabar,
      1.006,
      [-0.283, 0.115],
      [-0.221, 0.178],
      [-0.121, 0.209],
      [0.121, 0.209],
      [0.221, 0.178],
      [0.283, 0.115],
    )
      .rotateY(PI / 2)
      .translate(0, 0, 0.31),
    ...[-0.337, 0.337].map((x) =>
      plate(
        brass,
        0.079,
        [-0.308, 0.115],
        [-0.228, 0.193],
        [-0.117, 0.229],
        [0.117, 0.229],
        [0.228, 0.193],
        [0.308, 0.115],
      )
        .rotateY(PI / 2)
        .translate(x, 0, 0.31),
    ),
    block(copper, 0.23, 0.026, 0.094, 0, 0.218, 0.31),
  ])
  const circuit = piece(
    lid,
    [
      block(stone, 0.54, 0.067, 0.54, 0, 0.158, 0.311),
      ...[-1, 1].map((s) => block(sky, 0.178, 0.018, 0.03, s * 0.11, 0.197, 0.31)),
      block(sky, 0.127, 0.025, 0.013, 0, -0.024, 0.727),
      ...[-1, 1].map((s) => block(hot, 0.21, 0.036, 0.022, s * 0.19, 0.09, 0.623)),
    ],
    false,
  )
  const prize = haze(chest, 0.54, 1.45, 0xffa124)
  const coins = motes(chest, amber, 0.46, 0.76)

  // Twin crescents hold the floating seal. The two worlds exchange an
  // engraved circular frame for a segmented blue targeting reticle.
  const shrine = place('seal', 1.86)
  piece(shrine, [
    spun(
      stone,
      [0, 0],
      [0.53, 0],
      [0.49, 0.108],
      [0.348, 0.17],
      [0.259, 0.335],
      [0.314, 0.399],
      [0.241, 0.447],
      [0, 0.447],
    ),
    spun(brass, [0.51, 0.073], [0.477, 0.12], [0.367, 0.166]),
    spun(copper, [0.27, 0.309], [0.32, 0.382], [0.319, 0.406]),
    spun(sky, [0.254, 0.292], [0.258, 0.318]),
    ...radial(8, () => jewel(brass, 0, 0.198, 0.344, 0.045, 0.09, 0.049)),
    ...[-1, 1].flatMap((sign) => [
      plate(
        brass,
        0.156,
        [0.12, 0.18],
        [0.402, 0.4],
        [0.517, 0.825],
        [0.393, 0.66],
        [0.3, 0.458],
        [0.147, 0.387],
      ).scale(sign, 1, 1),
      plate(stone, 0.168, [0.126, 0.2], [0.391, 0.415], [0.483, 0.766], [0.35, 0.48], [0.149, 0.357]).scale(
        sign,
        1,
        1,
      ),
      jewel(sky, 0.476 * sign, 0.726, 0.077, 0.039, 0.075, 0.025),
    ]),
  ])
  const gem = piece(
    shrine,
    [
      jewel(azurite, 0, 0, 0, 0.198, 0.337, 0.198),
      jewel(sky, 0, 0.035, 0, 0.154, 0.264, 0.154).rotateY(PI / 4),
      jewel(chalk, 0, 0.044, 0, 0.12, 0.217, 0.12),
    ],
    false,
  )
  const wheel = new T.Group()
  wheel.position.set(0, 0.933, -0.071)
  wheel.rotation.x = -pitch * 0.73
  shrine.add(wheel)
  const ring = piece(
    wheel,
    [
      halo(brass, 0.418, 0.028, 0).rotateX(PI / 2),
      halo(sky, 0.372, 0.013, 0).rotateX(PI / 2),
      ...radial(4, () => jewel(light, 0, 0, 0.408, 0.047, 0.026, 0.079)).map((g) => g.rotateX(PI / 2)),
    ],
    false,
  )
  const scope = piece(
    wheel,
    [
      ...radial(6, () => halo(sky, 0.409, 0.038, 0, 0, 0.78)).map((g) => g.rotateX(PI / 2)),
      ...radial(12, (i) => block(i % 2 ? light : azurite, 0.025, 0.022, 0.058, 0, 0, 0.461)).map((g) =>
        g.rotateX(PI / 2),
      ),
    ],
    false,
  )
  const sealMist = haze(shrine, 0.925, 1.74, 0x23bfff)
  const sealDust = motes(shrine, sky, 0.39, 0.96)
  const litSeal = piece(
    shrine,
    [
      jewel(gold, 0, 0.64, 0, 0.194, 0.212, 0.194),
      ...radial(8, () => jewel(amber, 0, 0.49, 0.229, 0.05, 0.065, 0.124).rotateX(-0.16)),
      halo(light, 0.661, 0.028, 0.024),
    ],
    false,
  )

  // A spring cut into stone, with four small jets and a moving wave travelling
  // across the pool. In the city the same well becomes a medical dispenser.
  const spring = place('spring', 2.05)
  piece(spring, [
    spun(
      stone,
      [0, 0],
      [0.515, 0],
      [0.508, 0.073],
      [0.435, 0.092],
      [0.528, 0.254],
      [0.546, 0.324],
      [0.412, 0.335],
      [0.389, 0.242],
      [0, 0.174],
    ),
    spun(rim, [0.534, 0.287], [0.549, 0.328], [0.413, 0.339], [0.405, 0.321]),
    spun(water, [0.418, 0.307], [0, 0.307]),
    spun(mint, [0.476, 0.149], [0.487, 0.166]),
    ...radial(10, () => block(brass, 0.062, 0.063, 0.147, 0, 0.324, 0.48)),
    ...radial(4, () =>
      filament(mint, 0.016, [0, 0.338, 0], [0, 0.671, 0.136], [0, 0.627, 0.221], [0, 0.315, 0.33]),
    ),
    ...radial(4, () => halo(light, 0.068, 0.013, 0.315).translate(0, 0, 0.326)),
  ])
  const lotus = piece(
    spring,
    [
      ...radial(8, () => jewel(water, 0, 0, 0, 0.066, 0.052, 0.165).rotateX(-0.25).translate(0, 0.354, 0.128)),
      ...radial(8, () =>
        jewel(mint, 0, 0, 0, 0.062, 0.042, 0.125).rotateX(-0.59).translate(0, 0.411, 0.087).rotateY(0.38),
      ),
      jewel(chalk, 0, 0.489, 0, 0.083, 0.111, 0.083),
    ],
    false,
  )
  const med = piece(
    spring,
    [
      block(mint, 0.114, 0.38, 0.083, 0, 0.779, 0),
      block(mint, 0.379, 0.114, 0.083, 0, 0.779, 0),
      ...radial(4, () => halo(sky, 0.626, 0.031, 0.063, 0.1, 0.93)),
    ],
    false,
  )
  const ripple = piece(spring, [halo(mint, 0.386, 0.023, 0)], false)
  ripple.position.y = 0.318
  const spray = motes(spring, mint, 0.244, 0.67)
  const vapour = haze(spring, 0.535, 1.62, 0x1bffc1)

  // A horned dragon curled around a pearl in front of the altar. This is a
  // dimensional, untextured silhouette so the rim reads from the game camera.
  const altar = place('altar', 2.1)
  piece(altar, [
    spun(stone, [0, 0], [0.565, 0.012], [0.564, 0.115], [0.435, 0.175], [0.418, 0.222], [0.34, 0.268], [0, 0.268]),
    spun(brass, [0.599, 0.055], [0.562, 0.118], [0.482, 0.151]),
    spun(gold, [0.44, 0.182], [0.438, 0.211]),
    ...radial(8, () => jewel(copper, 0, 0.165, 0.488, 0.075, 0.126, 0.09)),
  ])
  const portal = new T.Group()
  altar.add(portal)
  portal.rotation.x = -pitch * 0.8
  portal.position.y = 0.961
  const serpent = piece(
    portal,
    [
      filament(
        gold,
        0.047,
        [-0.166, 0.047, 0],
        [-0.265, 0.195, 0],
        [-0.155, 0.344, 0],
        [0.072, 0.345, 0],
        [0.241, 0.226, 0],
        [0.296, 0.048, 0],
        [0.267, -0.143, 0],
        [0.109, -0.287, 0],
        [-0.115, -0.275, 0],
        [-0.219, -0.184, 0],
        [-0.241, -0.091, 0],
      ),
      plate(
        gold,
        0.078,
        [-0.276, 0.169],
        [-0.173, 0.119],
        [-0.08, 0.139],
        [0.082, 0.061],
        [0.053, -0.018],
        [-0.1, 0.029],
        [-0.186, -0.032],
        [-0.291, 0.036],
      ),
      plate(light, 0.088, [-0.221, 0.09], [-0.371, 0.289], [-0.269, 0.237], [-0.166, 0.112]),
      plate(gold, 0.076, [-0.282, -0.104], [-0.212, -0.18], [-0.183, -0.044], [-0.226, -0.065], [-0.277, -0.004]),
      filament(
        light,
        0.011,
        [0.012, 0.039, 0.048],
        [0.103, 0.001, 0.046],
        [0.168, 0.036, 0.027],
        [0.17, 0.126, 0.01],
      ),
      plate(amber, 0.055, [-0.109, 0.094], [-0.182, 0.237], [-0.126, 0.195], [-0.118, 0.261], [-0.066, 0.115]),
      jewel(dark, -0.091, 0.077, 0.041, 0.048, 0.02, 0.014),
      jewel(chalk, 0.022, -0.122, 0.05, 0.081, 0.081, 0.081),
      ...Array.from({ length: 9 }, (_, i) =>
        jewel(amber, 0.363, 0, 0, 0.062, 0.035, 0.026).rotateZ(i * 0.353 - 1.047),
      ),
      halo(amber, 0.536, 0.03, 0).rotateX(PI / 2),
    ],
    false,
  )
  const sigil = piece(
    portal,
    [
      ...radial(8, (i) => halo(i % 2 ? gold : light, 0.629, 0.034, 0, 0.05, 0.47)).map((g) => g.rotateX(PI / 2)),
      ...radial(8, () => jewel(brass, 0, 0, 0.613, 0.038, 0.034, 0.088)).map((g) => g.rotateX(PI / 2)),
    ],
    false,
  )
  const aura = haze(altar, 0.94, 2.2, 0xff9b22)
  const portalDust = motes(altar, amber, 0.526, 1.32)
  const finished = piece(
    altar,
    [jewel(mint, 0, 0.517, 0, 0.154, 0.244, 0.154), halo(mint, 0.716, 0.033, 0.026)],
    false,
  )

  // Shared exit meshes, one per simultaneous route rather than per room.
  const route = place('gate', 0)
  piece(
    route,
    [
      ...radial(4, () => halo(light, 0.647, 0.022, 0.029, 0.17, 1.15)),
      ...radial(4, () => jewel(amber, 0, 0.032, 0.626, 0.047, 0.021, 0.091)),
      ...[-0.145, 0.069].map((shift, i) =>
        plate(
          i ? light : amber,
          0.017,
          [-0.25, 0.015],
          [0, 0.169],
          [0.25, 0.015],
          [0.25, -0.045],
          [0, 0.084],
          [-0.25, -0.045],
        )
          .rotateX(PI / 2)
          .translate(0, 0.035, shift),
      ),
    ],
    false,
  )
  const dust = motes(route, light, 0.51, 0.41)
  const gates = Array.from(
    { length: Math.max(...Object.values(sites).map((s) => s.stops.filter((p) => p.kind === 'gate').length)) },
    (_, i) => {
      const g = i ? route.clone() : route
      if (i) root.add(g)
      return { g, dust: g.children[route.children.indexOf(dust)] }
    },
  )
  const props = { cache: chest, seal: shrine, spring, altar }
  let active: Area | undefined
  function position(area: Area) {
    active = area
    for (const g of Object.values(props)) g.visible = false
    let n = 0
    const { home, stops } = sites[area]
    for (const stop of stops) {
      if (stop.kind === 'shop') continue
      if (stop.kind === 'gate') {
        const g = gates[n++].g
        g.visible = true
        g.position.copy(stop.position)
        g.scale.setScalar(area === 'bridge' ? 0.74 : 1)
        g.rotation.y = Math.atan2(stop.position.x - home.x, stop.position.z - home.z)
      } else {
        const g = props[stop.kind]
        g.position.copy(stop.position)
        g.visible = true
      }
    }
    for (; n < gates.length; n++) gates[n].g.visible = false
  }

  return (
    area: Area,
    future: boolean,
    time: number,
    reduced: boolean,
    opened: boolean,
    sealed: boolean,
    completed: boolean,
    fighting=false,
  ) => {
    if (active !== area) position(area)
    const t = reduced ? 0 : time
    night.value = Number(future)
    const pulse = 0.5 + 0.5 * sin(t * 2.3)
    for (const { g, dust } of gates)
      if (g.visible) {
        dust.visible = !reduced
        dust.position.y = 0.06 + 0.14 * pulse
        dust.rotation.y = t * 0.29
      }
    if (chest.visible) {
      lid.rotation.x = opened ? -1.86 : 0
      crown.visible = !future
      circuit.visible = future
      coins.visible = !opened && !reduced
      coins.position.y = 0.266 + 0.114 * pulse
      coins.rotation.y = t * 0.54
      prize.mesh.visible = !opened
      prize.alpha.value = 0.18 + 0.147 * pulse
    }
    if (shrine.visible) {
      gem.visible = wheel.visible = !sealed
      litSeal.visible = sealed
      sealDust.visible = !sealed && !reduced
      sealDust.rotation.y = t * 0.37
      sealDust.position.y = 0.421 + 0.124 * pulse
      sealMist.mesh.position.y = sealed ? 0.61 : 0.922
      sealMist.mesh.material.color.setHex(sealed ? 0xffb827 : 0x24adff)
      sealMist.alpha.value = sealed ? 0.29 : 0.47 + 0.151 * pulse
      gem.rotation.y = t * 1.28
      gem.position.y = 0.921 + 0.082 * pulse
      ring.visible = !future
      scope.visible = future
      wheel.rotation.z = t * (future ? -0.41 : 0.205)
    }
    if (spring.visible) {
      lotus.visible = !future
      med.visible = future
      const phase = reduced ? 0.72 : (t * 0.77) % 1
      ripple.scale.setScalar(0.3 + 0.7 * phase)
      med.position.y = 0.063 * pulse
      lotus.position.y = 0.024 * pulse
      spray.visible = !reduced
      spray.position.y = 0.376 + 0.143 * pulse
      spray.rotation.y = -t * 0.4
      vapour.alpha.value = 0.4 + 0.098 * pulse
    }
    altar.visible=area==='vault'&&!fighting
    if (altar.visible) {
      portal.visible = !completed
      portal.position.y = 0.925 + 0.07 * pulse
      finished.visible = completed
      finished.rotation.y = t
      portalDust.visible = !completed && !reduced
      portalDust.position.y = 0.278 + 0.171 * pulse
      portalDust.rotation.y = t * 0.42
      sigil.rotation.z = (future ? -0.6 : 0.21) * t
      serpent.rotation.z = sin(t * 0.78) * 0.067
      aura.mesh.material.color.setHex(completed ? 0x39ffbf : 0xffae35)
      aura.mesh.position.y = completed ? 0.54 : 0.92
      aura.alpha.value = completed ? 0.34 : 0.41 + 0.124 * pulse
    }
  }
}
