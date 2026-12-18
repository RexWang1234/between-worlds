import { MathUtils } from 'three/webgpu'
import { type body, jewel, plate, ring, stalk, type Finish } from './creature-parts.ts'

const { PI, sin } = Math
const gold: Finish = [0xf3b949, 0x8298cc]
const dark: Finish = [0x4c1820, 0x0e152c]
const scale: Finish = [0x8b281a, 0x363c74]
const light: Finish = [0xffb137, 0x35e6ff, 1.3]
const blaze: Finish = [0xf52b03, 0xff0e51, 1.3]
const tooth: Finish = [0xffedbd, 0x8ffbff, 0.51]

// Both masks cover the same thorax, keeping the hurt position fixed during
// swaps. All four pieces use the body shader and one draw per visible part.
export function regalia(part: ReturnType<typeof body>['part']) {
  const beast = part([
    plate(
      dark,
      0.117,
      [-0.271, 0.227],
      [-0.192, 0.375],
      [0, 0.306],
      [0.192, 0.375],
      [0.271, 0.227],
      [0.159, 0.017],
      [0, -0.096],
      [-0.159, 0.017],
    ),
    jewel(gold, 0, 0.296, 0.064, 0.067, 0.149, 0.067),
    jewel(blaze, 0, 0.289, 0.124, 0.029, 0.054, 0.021),
    jewel(gold, 0, 0.087, 0.117, 0.102, 0.065, 0.053),
    ...[-1, 1].flatMap((s) =>
      [
        plate(
          gold,
          0.077,
          [0.09, 0.286],
          [0.273, 0.439],
          [0.32, 0.631],
          [0.368, 0.52],
          [0.346, 0.378],
          [0.214, 0.216],
        ).translate(0, 0, 0.006),
        plate(
          scale,
          0.095,
          [0.159, 0.289],
          [0.293, 0.414],
          [0.336, 0.526],
          [0.305, 0.366],
          [0.226, 0.267],
        ).translate(0, 0, 0.004),
        plate(
          gold,
          0.055,
          [0, 0.256],
          [0.278, 0.376],
          [0.359, 0.441],
          [0.259, 0.281],
          [0.058, 0.188],
        ).translate(0, 0, 0.065),
        plate(blaze, 0.054, [0.049, 0.153], [0.217, 0.24], [0.178, 0.148], [0.102, 0.131]).translate(
          0,
          0,
          0.077,
        ),
        plate(tooth, 0.057, [0.074, 0.153], [0.171, 0.194], [0.139, 0.152]).translate(0, 0, 0.081),
        plate(
          gold,
          0.063,
          [0.135, 0.103],
          [0.254, 0.165],
          [0.303, 0.222],
          [0.296, 0.074],
          [0.125, -0.03],
        ).translate(0, 0, 0.046),
        plate(tooth, 0.047, [0.067, 0.073], [0.135, 0.082], [0.112, -0.04], [0.065, -0.14]).translate(
          0,
          0,
          0.109,
        ),
        stalk(
          gold,
          0.014,
          [0.032, 0.085, 0.152],
          [0.18, 0.122, 0.183],
          [0.288, 0.015, 0.134],
          [0.388, 0.063, 0.101],
          [0.356, 0.118, 0.089],
        ),
      ].map((g) => g.scale(s, 1, 1)),
    ),
  ])
  const visor = part([
    plate(
      dark,
      0.109,
      [-0.25, 0.274],
      [-0.114, 0.416],
      [0.113, 0.416],
      [0.25, 0.274],
      [0.172, -0.047],
      [0, -0.16],
      [-0.172, -0.047],
    ),
    ring(gold, 0.164, 0.025, 0, 0.186, 0.058),
    ring(blaze, 0.124, 0.018, 0, 0.186, 0.068),
    jewel(blaze, 0, 0.186, 0.068, 0.118, 0.113, 0.071),
    jewel(tooth, 0, 0.179, 0.139, 0.068, 0.051, 0.049),
    ...[-1, 1].flatMap((s) =>
      [
        plate(
          scale,
          0.082,
          [0.161, 0.293],
          [0.382, 0.603],
          [0.338, 0.321],
          [0.291, 0.146],
          [0.17, 0.052],
          [0.065, -0.116],
          [0.169, -0.092],
          [0.094, -0.239],
          [0.289, -0.071],
          [0.259, 0.03],
          [0.387, 0.184],
          [0.306, 0.18],
          [0.44, 0.305],
        ),
        plate(light, 0.097, [0.177, 0.305], [0.372, 0.57], [0.261, 0.348]),
        plate(gold, 0.109, [0.207, 0.266], [0.366, 0.269], [0.23, 0.113]),
        plate(blaze, 0.105, [0.216, 0.111], [0.246, -0.041], [0.16, -0.1]),
      ].map((g) => g.scale(s, 1, 1)),
    ),
  ])
  beast.position.z = visor.position.z = 0.276
  // A second ring of outward-facing blades deploys when the health gate
  // opens. The two eras have different spacing, blade profile and rotation.
  const sun = part([
    ring(blaze, 0.758, 0.021),
    ring(gold, 0.704, 0.017),
    ...Array.from({ length: 12 }, (_, i) =>
      [
        plate(
          gold,
          0.053,
          [-0.089, 0.704],
          [0.005, 0.617],
          [0.086, 0.722],
          [0.103, 0.884],
          [0.034, 0.819],
          [0.029, 0.942],
          [-0.052, 1.047],
          [-0.027, 0.911],
        ),
        plate(
          blaze,
          0.058,
          [-0.058, 0.713],
          [0.005, 0.681],
          [0.067, 0.73],
          [0.019, 0.795],
          [-0.028, 0.973],
          [-0.008, 0.842],
        ),
        jewel(light, 0, 0.706, 0, 0.042, 0.081, 0.053),
      ].map((g) => g.rotateZ((i * PI) / 6)),
    ).flat(),
  ])
  const rotor = part([
    ...Array.from({ length: 8 }, (_, i) =>
      [
        ring(blaze, 0.827, 0.019, 0, 0, 0, 0.203 * PI),
        ring(light, 0.691, 0.012, 0, 0, 0, 0.236 * PI),
        plate(
          dark,
          0.098,
          [0.679, -0.083],
          [0.783, -0.082],
          [0.957, 0.087],
          [0.965, 0.428],
          [0.891, 0.334],
          [0.863, 0.147],
          [0.689, 0.053],
        ),
        plate(blaze, 0.115, [0.759, -0.055], [0.95, 0.115], [0.955, 0.316], [0.925, 0.14]),
        plate(light, 0.119, [0.688, -0.023], [0.789, -0.018], [0.82, 0.056], [0.713, 0.019]),
      ].map((g) => g.rotateZ((i * PI) / 4)),
    ).flat(),
  ])
  sun.position.set(0, 0.222, -0.29)
  rotor.position.copy(sun.position)
  let start: number | undefined
  return (t: number, future: boolean, enraged: boolean, wind: number, strike: number) => {
    beast.visible = !future
    visor.visible = future
    rotor.visible = enraged && future
    sun.visible = enraged && !future
    if (!enraged) {
      start = undefined
      return 0
    }
    start ??= t
    const open = t > 0 ? MathUtils.smoothstep(t - start, 0, 0.235) : 1
    const orbit = future ? rotor : sun
    orbit.scale.setScalar((0.43 + 0.46 * open) * (1 + 0.056 * wind - 0.12 * strike + 0.019 * sin(6 * t)))
    orbit.rotation.z = (future ? -1.48 : 0.45) * t + (future ? -1 : 1) * (0.32 * open + 0.25 * strike)
    return open
  }
}
