import * as T from 'three/webgpu'
import { body, jewel, pebble, plate, ring, spun, stalk, type Finish, type Species } from './creature-parts.ts'

const { sin, cos, PI } = Math
const black: Finish = [0x201b2a, 0x0b1123]
const coat: Finish = [0x522339, 0x2d2850]
const trim: Finish = [0xe9a953, 0x8cb4dd]
const red: Finish = [0xc62119, 0xe10d71, 0.26]
const eye: Finish = [0xff481a, 0xff247d, 1.95]
const steel: Finish = [0xfce8bb, 0x5afaff, 0.85]
const edge: Finish = [0xfffaf0, 0xdaffff, 1.45]

// A low, forward stance, a broad hat and a trailing scarf read from above.
// Both forms keep the same grip, support foot and moment of contact.
export function duelist(material: T.Material): Species {
  const { root, part, sides } = body(material)
  const torso = part([
    spun(
      black,
      [0, -0.11],
      [0.173, -0.078],
      [0.144, 0.151],
      [0.232, 0.38],
      [0.166, 0.493],
      [0.081, 0.5],
      [0.078, 0.558],
      [0, 0.558],
    ).scale(1, 0.99, 0.74),
    spun(coat, [0.295, -0.29], [0.227, -0.215], [0.181, -0.01], [0.172, 0.093]).scale(1, 1, 0.7),
    spun(trim, [0.286, -0.29], [0.276, -0.264]).scale(1, 1, 0.72),
    spun(red, [0.187, -0.003], [0.176, 0.078]).scale(1, 1, 0.84),
    spun(trim, [0.181, 0.074], [0.177, 0.09]).scale(1, 1, 0.84),
    jewel(trim, 0, 0.038, 0.148, 0.1, 0.075, 0.045),
    jewel(black, 0, 0.038, 0.183, 0.068, 0.055, 0.026),
    jewel(eye, 0, 0.038, 0.208, 0.025, 0.039, 0.022),
    plate(coat, 0.09, [-0.202, 0.447], [0.1, 0.431], [-0.091, 0.138], [-0.196, 0.276]).translate(0, 0, 0.093),
    plate(trim, 0.11, [0.165, 0.474], [0.195, 0.444], [-0.074, 0.105], [-0.126, 0.1]).translate(0, 0, 0.1),
    plate(coat, 0.1, [0.21, 0.406], [0.127, 0.116], [-0.052, 0.105]).translate(0, 0, 0.086),
    spun(red, [0.162, 0.419], [0.214, 0.476], [0.184, 0.538], [0.088, 0.548]).scale(1, 1, 0.95),
    jewel(red, -0.161, 0.527, -0.122, 0.092, 0.092, 0.083),
    jewel(trim, 0, 0.297, -0.145, 0.114, 0.153, 0.058),
    jewel(eye, 0, 0.297, -0.19, 0.058, 0.085, 0.028),
  ])
  const head = part(
    [
      pebble(black, 0, 0.034, 0, 0.158, 0.197, 0.163),
      plate(
        trim,
        0.041,
        [-0.126, 0.075],
        [0.136, 0.075],
        [0.085, -0.064],
        [0, -0.126],
        [-0.092, -0.064],
      ).translate(0, 0, 0.126),
      plate(black, 0.051, [-0.14, 0.061], [0.14, 0.061], [0, -0.025]).translate(0, 0, 0.134),
      plate(
        eye,
        0.06,
        [-0.13, 0.052],
        [0, 0.021],
        [0.13, 0.052],
        [0.101, 0.01],
        [0, -0.008],
        [-0.101, 0.01],
      ).translate(0, 0, 0.14),
      jewel(black, 0, -0.078, 0.139, 0.094, 0.073, 0.032),
    ],
    torso,
  )
  head.position.set(0, 0.611, 0.034)
  const hat = part(
    [
      spun(black, [0, 0.087], [0.433, 0.041], [0.371, 0.116], [0.118, 0.241], [0.034, 0.258], [0, 0.267]),
      spun(trim, [0.43, 0.037], [0.438, 0.055], [0.405, 0.08]),
      spun(red, [0.221, 0.187], [0.166, 0.221]),
      jewel(trim, 0, 0.268, 0, 0.045, 0.068, 0.045),
      ...Array.from({ length: 8 }, (_, i) =>
        stalk(coat, 0.009, [0, 0.24, 0.085], [0, 0.15, 0.308], [0, 0.072, 0.42]).rotateY((i * PI) / 4),
      ),
    ],
    head,
  )
  hat.rotation.x = -0.055
  const helmet = part(
    [
      spun(coat, [0.168, 0.092], [0.156, 0.168], [0.094, 0.211], [0, 0.217]),
      plate(black, 0.16, [-0.192, 0.095], [0, 0.21], [0.192, 0.095], [0, 0.043]).translate(0, 0, 0.088),
      jewel(eye, 0, 0.126, 0.168, 0.035, 0.054, 0.03),
      ...[-1, 1].flatMap((s) => [
        plate(black, 0.064, [0.132, 0.046], [0.24, 0.082], [0.253, 0.38], [0.148, 0.178])
          .scale(s, 1, 1)
          .rotateX(-0.63),
        plate(eye, 0.076, [0.164, 0.074], [0.208, 0.132], [0.25, 0.35], [0.185, 0.234])
          .scale(s, 1, 1)
          .rotateX(-0.63),
        jewel(trim, s * 0.161, 0.021, 0, 0.057, 0.13, 0.107),
      ]),
    ],
    head,
  )
  const scarf = part(
    [
      plate(
        red,
        0.021,
        [0, 0],
        [0.217, 0.124],
        [0.558, 0.082],
        [0.913, 0.214],
        [0.757, 0.014],
        [0.886, 0.012],
        [0.569, -0.081],
        [0.235, 0.023],
        [0, -0.086],
      ),
      plate(
        trim,
        0.024,
        [0.167, 0.082],
        [0.242, 0.102],
        [0.573, 0.065],
        [0.704, 0.109],
        [0.565, 0.029],
        [0.222, 0.074],
      ),
    ],
    torso,
  )
  scarf.position.set(-0.124, 0.482, -0.136)
  const limbs = sides((side, sign) => {
    const thigh = part(
      [
        spun(black, [0, -0.41], [0.082, -0.386], [0.11, -0.205], [0.103, 0.007], [0, 0.034]),
        spun(coat, [0.128, -0.291], [0.142, -0.199], [0.113, -0.045]).scale(0.96, 1, 1.1),
        spun(trim, [0.128, -0.302], [0.133, -0.276]),
        jewel(trim, 0, -0.374, 0.053, 0.086, 0.091, 0.072),
      ],
      side,
    )
    thigh.position.x = 0.113
    const shin = part(
      [
        spun(black, [0, -0.423], [0.069, -0.39], [0.097, -0.16], [0.081, 0], [0, 0]),
        spun(trim, [0.095, -0.147], [0.093, -0.12]),
        plate(coat, 0.048, [-0.073, -0.1], [0, -0.045], [0.073, -0.1], [0, -0.348]).translate(0, 0, 0.079),
        jewel(red, 0, -0.16, 0.097, 0.024, 0.088, 0.014),
      ],
      thigh,
    )
    shin.position.y = -0.403
    const boot = part([pebble(black, 0, -0.019, 0.045, 0.081, 0.065, 0.144)], shin)
    boot.position.y = -0.403

    const arm = part(
      [
        spun(coat, [0, -0.311], [0.092, -0.307], [0.115, -0.17], [0.101, 0.04], [0, 0.067]),
        pebble(black, 0, 0.004, 0, 0.121, 0.109, 0.143),
        spun(trim, [0.122, -0.065], [0.133, -0.041], [0.119, 0.027]),
        jewel(red, 0.123, -0.006, 0, 0.053, 0.074, 0.084),
      ],
      torso,
    )
    arm.position.set(sign * 0.208, 0.398, 0)
    const fore = part(
      [
        spun(black, [0, -0.31], [0.058, -0.284], [0.092, -0.026], [0, 0.033]),
        spun(trim, [0.082, -0.135], [0.102, -0.066]),
        spun(red, [0.075, -0.239], [0.079, -0.208]),
        pebble(black, 0, -0.297, 0, 0.078, 0.087, 0.092),
      ],
      arm,
    )
    fore.position.y = -0.288
    const knife = part(
      [
        stalk(black, 0.033, [0, 0, -0.237], [0, 0, 0], [0, 0, 0.138]),
        jewel(trim, 0, 0, -0.217, 0.053, 0.053, 0.064),
        ring(trim, 0.069, 0.023, 0, 0, 0.12),
        plate(
          steel,
          0.035,
          [0.079, -0.043],
          [0.61, -0.029],
          [0.821, 0.006],
          [1.013, 0.123],
          [0.822, 0.061],
          [0.615, 0.068],
          [0.117, 0.046],
        ).rotateY(-PI / 2),
        plate(
          edge,
          0.04,
          [0.137, -0.047],
          [0.719, -0.032],
          [1.017, 0.126],
          [0.722, -0.007],
          [0.146, -0.023],
        ).rotateY(-PI / 2),
        plate(red, 0.048, [0.19, 0.004], [0.727, 0.002], [0.532, 0.028], [0.19, 0.023]).rotateY(-PI / 2),
      ],
      fore,
    )
    knife.position.y = -0.297
    knife.scale.z = sign === 1 ? 0.7 : 1
    return { thigh, shin, boot, arm, fore, knife, sign }
  })
  return {
    root,
    pose({ time: t, future, wind, lunging, chase, lift, landing, recoil, lateral, reaction }) {
      const phase = t * 10.3
      const run = chase ? 1 : 0
      const hip = 0.824 - 0.16 * wind - 0.132 * lunging - 0.135 * landing - 0.047 * run * Math.abs(cos(phase))
      root.position.y = hip - 1.03
      torso.rotation.set(
        0.12 + 0.18 * run + 0.08 * wind + 0.44 * lunging + 0.39 * recoil + 0.39 * landing,
        -0.21 - 0.51 * wind + 0.67 * lunging + 0.19 * run * sin(phase),
        -0.27 * lateral,
      )
      head.rotation.set(-0.6 * torso.rotation.x, -0.8 * torso.rotation.y, 0)
      hat.visible = !future
      helmet.visible = future
      scarf.rotation.set(
        0.34 * sin(5 * t),
        2.08 + 0.27 * sin(4 * t),
        -0.47 + 0.25 * run + 0.55 * lunging + 0.15 * sin(7 * t),
      )
      scarf.scale.x = future ? 0.63 : 1
      for (const { thigh, shin, boot, arm, fore, knife, sign: s } of limbs) {
        // Equal femur and tibia lengths let the foot keep its contact
        // through the crouch and follow-through without scaling either leg.
        const stride = run * s * sin(phase)
        const z =
          0.125 * s * (1 - run) + 0.315 * stride + 0.09 * wind * s - 0.473 * lunging * s + 0.126 * s * lift
        const h = hip - 0.086 - 0.17 * run * Math.max(0, s * cos(phase)) - (0.14 + 0.068 * s) * lift
        const bend = Math.acos(Math.min(1, Math.hypot(h, z) / 0.806))
        thigh.rotation.set(-Math.atan2(z, h) - bend, 0, 0.049 + 0.09 * wind + 0.06 * lunging, 'ZXY')
        shin.rotation.x = 2 * bend
        boot.rotation.x =
          -(thigh.rotation.x + shin.rotation.x) + 0.33 * lift + 0.2 * run * Math.max(0, s * cos(phase))
        boot.rotation.z = -thigh.rotation.z
        const lead = s < 0
        const extension = lead ? lunging : wind * 0.52
        const pull = lead ? wind : lunging
        arm.rotation.set(
          -0.22 + 0.49 * stride - 1.61 * extension + 0.66 * pull + 0.32 * reaction,
          0.13 * s,
          s * (0.32 + 0.32 * pull - 0.215 * extension),
          'ZXY',
        )
        fore.rotation.x = -1.02 + 0.87 * extension + 0.19 * pull
        knife.rotation.set(
          1.15 + 0.23 * extension,
          s * (0.95 + 1.19 * pull - 0.76 * extension),
          s * 0.13,
          'XYZ',
        )
      }
    },
  }
}
