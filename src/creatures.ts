import * as T from 'three/webgpu'
import type { SentinelPose } from './combat.ts'
import {
  body,
  jewel,
  pebble,
  plate,
  ring,
  spun,
  stalk,
  type Finish,
  type Motion,
  type Species,
} from './creature-parts.ts'
import { duelist } from './shadow-duelist.ts'
import { regalia } from './guardian-regalia.ts'
export { enamel, jewel, plate, spun, type Finish } from './creature-parts.ts'
const { sin, cos, PI } = Math
// The same pivot points serve both eras. Stepped metallic edges and luminous
// inlays are paired in vertex colours instead of loading a second model.
const ink: Finish = [0x291833, 0x101831]
const gold: Finish = [0xf1b94f, 0xa1bcda]
const silk: Finish = [0xffefac, 0x91ebff, 0.46]
const iris: Finish = [0xfe4322, 0xfe1d65, 1.26]
const spark: Finish = [0xfffdd8, 0xd6ffff, 1.6]
const bloom: Finish = [0xce265e, 0x8b29ca]
const violet: Finish = [0x702568, 0x43328f]
const jade: Finish = [0x168d78, 0x235aa7]
const vein: Finish = [0x5cffe5, 0x24faff, 0.87]
const coal: Finish = [0x423a42, 0x1b293d]
const copper: Finish = [0xbd5030, 0x436184]
const hot: Finish = [0xff943c, 0xff284e, 0.93]

// Four panels rotate independently. The hindwings trail behind the front
// pair on the upstroke and close around the abdomen during recoil.
function moth(material: T.Material, boss: boolean): Species {
  const { root, part, sides } = body(material)
  const crown = boss ? regalia(part) : null
  const dark = boss ? ink : violet
  const field = boss ? bloom : jade
  const line = boss ? hot : vein
  part([
    pebble(ink, 0, 0, 0, 0.187, 0.274, 0.204),
    pebble(field, 0, -0.18, -0.07, 0.145, 0.24, 0.15),
    spun(gold, [0.105, -0.285], [0.157, -0.22], [0.151, -0.188]),
    jewel(line, 0, -0.345, -0.11, 0.085, 0.183, 0.081),
    pebble(dark, 0, 0.19, 0.053, 0.206, 0.184, 0.22),
    plate(
      gold,
      0.066,
      [-0.214, 0.318],
      [0, 0.243],
      [0.214, 0.318],
      [0.105, 0.122],
      [0, 0.081],
      [-0.105, 0.122],
    ).translate(0, 0, 0.201),
    jewel(iris, 0, 0.187, 0.248, 0.067, 0.093, 0.071),
    jewel(spark, 0, 0.205, 0.307, 0.022, 0.061, 0.022),
  ])
  const wings = sides((side) => {
    part(
      [
        stalk(
          gold,
          0.014,
          [0.061, 0.242, 0.114],
          [0.11, 0.384, 0.145],
          [0.229, 0.457, 0.147],
          [0.287, 0.499, 0.095],
        ),
        jewel(line, 0.297, 0.5, 0.095, 0.043, 0.081, 0.036).rotateZ(-0.48).translate(-0.194, 0.19, 0),
        stalk(ink, 0.018, [0.08, -0.056, 0.113], [0.16, -0.094, 0.241], [0.118, -0.232, 0.218]),
      ],
      side,
    )
    const upper = part(
      [
        plate(
          dark,
          0.057,
          [0, 0.016],
          [0.194, 0.279],
          [0.58, 0.475],
          [0.993, 0.578],
          [0.937, 0.417],
          [0.921, 0.244],
          [0.792, 0.049],
          [0.635, -0.071],
          [0.208, -0.124],
        ),
        plate(
          field,
          0.069,
          [0.08, 0.044],
          [0.248, 0.24],
          [0.523, 0.387],
          [0.89, 0.513],
          [0.767, 0.332],
          [0.837, 0.313],
          [0.736, 0.132],
          [0.474, -0.032],
          [0.212, -0.067],
        ),
        plate(
          silk,
          0.074,
          [0.047, 0.029],
          [0.279, 0.271],
          [0.599, 0.45],
          [0.986, 0.577],
          [0.625, 0.396],
          [0.326, 0.258],
        ),
        plate(
          gold,
          0.076,
          [0.05, 0.035],
          [0.398, 0.194],
          [0.795, 0.265],
          [0.422, 0.161],
          [0.714, 0.088],
          [0.351, 0.121],
        ),
        plate(line, 0.077, [0.129, 0.003], [0.329, 0.044], [0.437, 0.046], [0.338, 0.002], [0.192, -0.04]),
        pebble(gold, 0.567, 0.194, 0, 0.141, 0.135, 0.068),
        pebble(ink, 0.567, 0.194, 0, 0.109, 0.109, 0.086),
        jewel(line, 0.567, 0.194, 0.073, 0.056, 0.093, 0.061),
        jewel(line, 0.567, 0.194, -0.073, 0.056, 0.093, 0.061),
        jewel(silk, 0.824, 0.121, 0, 0.038, 0.053, 0.057),
        jewel(silk, 0.735, 0.026, 0, 0.035, 0.041, 0.05),
        jewel(silk, 0.642, -0.026, 0, 0.032, 0.029, 0.048),
      ],
      side,
    )
    upper.position.set(0.077, 0.097, -0.048)
    const lower = part(
      [
        plate(
          dark,
          0.055,
          [0, 0.011],
          [0.401, 0.145],
          [0.711, 0.022],
          [0.755, -0.129],
          [0.645, -0.288],
          [0.444, -0.397],
          [0.397, -0.604],
          [0.45, -0.821],
          [0.301, -0.657],
          [0.26, -0.368],
          [0.115, -0.294],
        ),
        plate(
          field,
          0.061,
          [0.018, 0.001],
          [0.559, 0.033],
          [0.668, -0.087],
          [0.618, -0.2],
          [0.395, -0.333],
          [0.297, -0.306],
          [0.275, -0.223],
        ),
        plate(
          gold,
          0.071,
          [0.015, 0.009],
          [0.59, -0.199],
          [0.398, -0.181],
          [0.428, -0.281],
          [0.379, -0.24],
          [0.342, -0.571],
          [0.305, -0.266],
        ),
        jewel(line, 0.57, -0.104, 0, 0.074, 0.072, 0.047),
        jewel(silk, 0.414, -0.747, 0, 0.034, 0.108, 0.032),
      ],
      side,
    )
    lower.position.set(0.06, -0.044, -0.084)
    let thorn: T.Mesh | undefined
    if (boss) {
      thorn = part(
        [
          plate(
            gold,
            0.048,
            [0, 0],
            [0.624, 0.195],
            [1.072, 0.145],
            [0.781, 0.031],
            [1.019, -0.095],
            [0.336, -0.119],
          ),
          plate(
            ink,
            0.057,
            [0, 0],
            [0.624, 0.144],
            [0.92, 0.134],
            [0.591, 0.019],
            [0.852, -0.076],
            [0.336, -0.084],
          ),
          jewel(iris, 0.692, 0.071, 0, 0.132, 0.049, 0.048),
        ],
        side,
      )
      thorn.position.set(0.083, 0.112, -0.18)
    }
    return { upper, lower, thorn }
  })
  if (boss) {
    const flame = [
      ring(gold, 0.544, 0.024, 0, 0.19, -0.28),
      ring(hot, 0.486, 0.012, 0, 0.19, -0.28),
      jewel(iris, 0, 0.546, 0, 0.107, 0.218, 0.088),
      jewel(silk, 0, 0.549, 0.085, 0.042, 0.113, 0.041),
    ]
    for (let i = -3; i <= 3; i++) {
      const tilt = i * 0.33
      flame.push(
        jewel(i % 2 ? hot : gold, 0, 0.578, 0, 0.052, i % 2 ? 0.12 : 0.193, 0.055)
          .rotateZ(tilt)
          .translate(0, 0.19, -0.28),
      )
    }
    part(flame)
  }

  return {
    root,
    pose({ time: t, wind, strike, reaction, future, wingFold, lunging, enraged }) {
      const awaken = crown?.(t, future, enraged, wind, strike) ?? 0
      const beat = sin(t * (boss ? 7.1 : 10.9)) * (1 - Math.abs(wingFold))
      for (const { upper, lower, thorn } of wings) {
        upper.rotation.set(
          -0.23,
          0.24 + 0.49 * beat + 0.77 * wind - 1.04 * strike + 0.94 * wingFold + lunging * 1.24,
          0.06 + 0.13 * beat + 0.38 * wind - 0.42 * strike - 0.27 * reaction - 0.39 * wingFold,
          'ZYX',
        )
        lower.rotation.set(
          0.34,
          0.27 + 0.33 * sin(t * (boss ? 7.1 : 10.9) - 0.8) + 0.45 * wind - 0.86 * strike + 0.64 * wingFold,
          -0.06 - 0.09 * beat - 0.16 * wind + 0.26 * strike - 0.41 * wingFold,
          'ZYX',
        )
        if (thorn) {
          thorn.rotation.set(
            0.15,
            0.56 + 0.23 * beat + wind - 0.97 * strike - 0.5 * awaken - lunging,
            0.41 + 0.23 * wind + 0.04 * beat - 0.34 * awaken,
          )
          thorn.scale.x = 1 + 0.31 * awaken
        }
        upper.scale.set(1 + 0.116 * awaken, future ? 0.86 : 1, 1)
        lower.scale.y = boss ? 0.75 : future ? 0.77 : 1
      }
      root.rotation.x = -0.17 + 0.09 * beat - 0.27 * wind + 0.52 * strike - 0.29 * reaction
      if (boss) root.position.y = 0.15
    },
  }
}

// The claws flare and then snap shut on a wide arc. Moving foot groups
// alternate diagonal tripods while the upper shell stays low and stable.
function beetle(material: T.Material): Species {
  const { root, part, sides } = body(material)
  const shell = part([
    pebble(ink, 0, -0.019, 0, 0.415, 0.31, 0.532),
    pebble(coal, 0, 0.044, 0.302, 0.344, 0.26, 0.322),
    pebble(copper, 0, 0.061, -0.124, 0.467, 0.363, 0.512),
    pebble(coal, 0, 0.089, -0.112, 0.437, 0.362, 0.513),
    stalk(gold, 0.027, [0, 0.253, -0.544], [0, 0.445, -0.141], [0, 0.394, 0.157], [0, 0.242, 0.356]),
    plate(
      gold,
      0.108,
      [0, -0.151],
      [0.49, 0.077],
      [0.289, 0.268],
      [0, 0.19],
      [-0.289, 0.268],
      [-0.49, 0.077],
    ).translate(0, 0, 0.326),
    plate(
      ink,
      0.139,
      [0, -0.106],
      [0.413, 0.093],
      [0.262, 0.203],
      [0, 0.148],
      [-0.262, 0.203],
      [-0.413, 0.093],
    ).translate(0, 0, 0.326),
    jewel(hot, 0, 0.069, 0.456, 0.086, 0.114, 0.212),
    jewel(gold, 0, 0.161, 0.536, 0.064, 0.186, 0.087),
    jewel(gold, 0, 0.437, -0.132, 0.154, 0.05, 0.251),
    jewel(ink, 0, 0.454, -0.132, 0.126, 0.053, 0.215),
    jewel(hot, 0, 0.485, -0.132, 0.078, 0.058, 0.168),
    jewel(spark, 0, 0.52, -0.132, 0.03, 0.035, 0.083),
  ])
  const sidesRig = sides((side, sign) => {
    part(
      [
        jewel(hot, 0.19, 0.066, 0.539, 0.107, 0.048, 0.061).rotateZ(0.32).translate(0.022, -0.047, 0),
        jewel(spark, 0.164, 0.06, 0.581, 0.047, 0.016, 0.026),
        jewel(hot, 0.151, 0.237, 0.412, 0.079, 0.036, 0.094),
        stalk(gold, 0.027, [0.11, 0.197, 0.355], [0.28, 0.269, 0.276], [0.365, 0.354, 0.191]),
        jewel(hot, 0.365, 0.354, 0.191, 0.047, 0.071, 0.046),
        jewel(copper, 0.236, 0.337, -0.283, 0.136, 0.081, 0.174),
        jewel(hot, 0.255, 0.393, -0.265, 0.041, 0.048, 0.114),
        // Layered plates over the rear joints read as gold armour by day
        // and a row of vented heat sinks in the lower city.
        ...[0, 1, 2].flatMap((i) =>
          [
            plate(
              copper,
              0.086,
              [0.137, 0.31],
              [0.416, 0.253],
              [0.604, 0.461],
              [0.399, 0.398],
              [0.214, 0.55],
            ),
            plate(gold, 0.095, [0.233, 0.348], [0.436, 0.306], [0.562, 0.435], [0.41, 0.363]),
            plate(hot, 0.099, [0.216, 0.389], [0.331, 0.374], [0.241, 0.492]),
          ].map((plate) => plate.rotateX(-0.55).translate(0, -0.062 * i, -0.013 - 0.115 * i)),
        ),
        stalk(gold, 0.019, [0.075, 0.397, -0.226], [0.316, 0.313, -0.193], [0.441, 0.155, -0.103]),
        stalk(hot, 0.017, [0.07, 0.442, -0.043], [0.282, 0.371, -0.031], [0.417, 0.239, 0.083]),
        stalk(gold, 0.018, [0.09, 0.313, -0.429], [0.256, 0.225, -0.438], [0.388, 0.109, -0.368]),
        jewel(copper, 0.391, 0.182, -0.064, 0.156, 0.172, 0.213),
        jewel(gold, 0.45, 0.185, -0.123, 0.084, 0.086, 0.232),
      ],
      side,
    )
    const claw = part(
      [
        plate(
          copper,
          0.127,
          [-0.073, -0.042],
          [0.142, -0.109],
          [0.247, 0.133],
          [0.203, 0.323],
          [0.095, 0.457],
          [-0.143, 0.55],
          [-0.05, 0.375],
          [0.017, 0.259],
          [-0.064, 0.16],
        ),
        plate(
          ink,
          0.149,
          [-0.033, 0.014],
          [0.113, -0.061],
          [0.206, 0.14],
          [0.182, 0.274],
          [-0.064, 0.49],
          [0.049, 0.246],
          [-0.034, 0.149],
        ),
        plate(gold, 0.159, [0.144, 0.242], [0.191, 0.323], [0.096, 0.46], [-0.143, 0.554], [-0.04, 0.396]),
        jewel(hot, 0.094, 0.146, 0, 0.062, 0.094, 0.112),
      ],
      side,
    )
    claw.position.set(0.258, -0.068, 0.279)
    claw.rotation.x = PI * 0.42
    const legs = [-1, 0, 1].map((i) => {
      const leg = part(
        [
          stalk(ink, 0.065, [0, 0, 0], [0.119, 0.034, 0], [0.258, -0.054, 0], [0.334, -0.268, 0.036]),
          jewel(copper, 0.181, 0.013, 0, 0.171, 0.104, 0.079),
          jewel(gold, 0.28, -0.006, 0, 0.065, 0.074, 0.064),
          jewel(coal, 0.326, -0.224, 0.024, 0.068, 0.18, 0.065),
        ],
        side,
      )
      leg.position.set(0.322, -0.078, i * 0.252 - 0.101)
      return leg
    })
    return { claw, legs, sign }
  })
  return {
    root,
    pose({ time: t, wind, strike, future, landing, lift, recoil, lateral }) {
      root.position.y = -0.547
      root.rotation.z = -lateral * (0.16 + lift * 0.36)
      shell.rotation.x = -0.18 * wind + 0.14 * strike + 0.27 * recoil + 0.21 * landing
      shell.position.y = -0.055 * landing
      shell.scale.y = 1 + 0.04 * sin(t * 3) + 0.097 * wind - 0.2 * landing
      for (const { claw, legs, sign } of sidesRig) {
        claw.rotation.z = 0.03 + 0.071 * sin(t * 4) - wind * 0.87 + strike * 0.385
        claw.rotation.x = PI * 0.434 - 0.68 * wind + 0.25 * strike - 0.37 * lift + 0.24 * landing
        claw.scale.y = future ? 1.08 : 1
        for (const [i, leg] of legs.entries()) {
          const phase = t * 11 + i * PI + (sign * PI) / 2
          leg.rotation.y = (1 - i) * 0.635 + 0.196 * sin(phase)
          leg.rotation.z = 0.217 * Math.max(0, cos(phase)) * (1 - wind) + 0.54 * lift + 0.22 * landing
        }
      }
    },
  }
}

// Open gimbals reveal the eye down the aim axis. Staggered cut-outs and the
// raised flame distinguish this long-range spirit even when seen from behind.
function wisp(material: T.Material): Species {
  const { root, part, sides } = body(material)
  const heart = part([
    pebble(ink, 0, 0, 0, 0.23, 0.248, 0.234),
    ring(vein, 0.241, 0.031),
    jewel(vein, 0, 0.021, 0.219, 0.117, 0.173, 0.089),
    jewel(spark, 0, 0.024, 0.285, 0.046, 0.105, 0.045),
    spun(gold, [0.056, -0.323], [0.183, -0.258], [0.253, -0.139], [0.184, -0.144]),
    jewel(vein, 0, -0.395, 0, 0.041, 0.11, 0.046),
    jewel(vein, 0, -0.547, 0, 0.021, 0.042, 0.025),
  ])
  const equator = part([
    ring(gold, 0.362, 0.017),
    jewel(vein, 0.361, 0, 0, 0.054, 0.068, 0.056),
    jewel(vein, -0.361, 0, 0, 0.054, 0.068, 0.056),
  ])
  const gimbals = [0, 1].map((i) => {
    const pieces = [
      ring(i ? jade : gold, 0.409, 0.026, 0, 0, 0, PI * 0.786),
      ring(vein, 0.37, 0.011, 0, 0, 0, PI * 0.786),
    ]
    for (let j = 0; j < 4; j++) {
      const angle = 0.82 * j
      pieces.push(jewel(j === 0 ? spark : gold, 0.408, 0, 0, 0.098, 0.052, 0.051).rotateZ(angle))
    }
    return part(pieces)
  })
  const flame = part([
    jewel(jade, 0, 0.294, 0.028, 0.181, 0.357, 0.139),
    jewel(vein, 0, 0.343, 0.078, 0.112, 0.249, 0.131),
    plate(
      jade,
      0.096,
      [-0.195, -0.083],
      [-0.293, 0.207],
      [-0.18, 0.387],
      [-0.112, 0.208],
      [-0.099, 0.519],
      [0.044, 0.73],
      [0.128, 0.88],
      [0.175, 0.65],
      [0.122, 0.409],
      [0.243, 0.493],
      [0.246, 0.24],
      [0.154, 0.037],
    ),
    plate(
      vein,
      0.115,
      [-0.103, 0.003],
      [-0.163, 0.275],
      [-0.064, 0.212],
      [0.013, 0.549],
      [0.117, 0.741],
      [0.067, 0.458],
      [0.154, 0.367],
      [0.156, 0.169],
    ),
    jewel(spark, 0, 0.28, 0, 0.047, 0.181, 0.093),
  ])
  flame.position.z = -0.084
  sides((side) => {
    part(
      [
        plate(
          gold,
          0.06,
          [0.105, -0.327],
          [0.323, -0.248],
          [0.419, -0.025],
          [0.245, -0.147],
          [0.367, -0.104],
          [0.283, -0.292],
        ),
        jewel(vein, 0.307, -0.264, 0.012, 0.045, 0.089, 0.049),
        jewel(jade, 0.176, -0.001, -0.092, 0.105, 0.092, 0.167),
        // The two hanging seals point back to the origin of the ranged bolt.
        stalk(gold, 0.014, [0.32, -0.238, 0.02], [0.5, -0.115, 0.077], [0.531, 0.095, 0.093]),
        plate(
          ink,
          0.053,
          [0.454, 0.147],
          [0.61, 0.147],
          [0.594, -0.27],
          [0.532, -0.391],
          [0.456, -0.264],
        ).translate(0, 0, 0.091),
        plate(
          [0xf7c171, 0x2772ad, 0.23],
          0.067,
          [0.489, 0.082],
          [0.57, 0.082],
          [0.567, -0.225],
          [0.532, -0.3],
          [0.494, -0.22],
        ).translate(0, 0, 0.091),
        jewel([0xc42b1c, 0x8bffff, 0.63], 0.531, -0.117, 0.123, 0.037, 0.113, 0.026),
        jewel(vein, 0.531, 0.147, 0.085, 0.082, 0.097, 0.067),
      ],
      side,
    )
  })
  return {
    root,
    pose({ time: t, wind, strike, reaction, future }) {
      root.position.y = 0.046 * sin(3.4 * t) + 0.11 * wind
      root.rotation.x = -0.125 - 0.28 * wind + 0.33 * strike
      heart.scale.setScalar(1 + 0.34 * wind - 0.14 * strike)
      equator.rotation.set(1.12 + t * 0.27, 0.32, t * 0.53, 'XZY')
      flame.scale.y = (future ? 0.73 : 0.88) + 0.07 * sin(t * 6) + 0.21 * wind
      flame.rotation.z = 0.135 * sin(t * 4.6)
      gimbals.forEach((mesh, i) => {
        mesh.rotation.set(
          (i ? 1 : -1) * (0.36 + 0.27 * sin(t * 1.1)) * (1 - wind),
          0,
          t * 1.28 + PI * i + strike + 0.46 * reaction,
        )
        mesh.scale.setScalar(1 + 0.235 * wind)
      })
    },
  }
}

// Build only the creatures that actually appear in this encounter.
export function creatures(parent: T.Object3D, material: T.Material) {
  type Form = SentinelPose['kind'] | 'assassin'
  const cache = new Map<Form, Species>()
  let visible: Species | undefined
  return (kind: Form, motion: Motion) => {
    if (visible) visible.root.visible = false
    if (kind === 'lantern') return
    let animal = cache.get(kind)
    if (!animal) {
      animal =
        kind === 'assassin'
          ? duelist(material)
          : kind === 'beetle'
            ? beetle(material)
            : kind === 'wisp'
              ? wisp(material)
              : moth(material, kind === 'boss')
      parent.add(animal.root)
      cache.set(kind, animal)
    }
    visible = animal
    visible.root.visible = true
    visible.pose(motion)
  }
}
