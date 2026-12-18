import * as T from 'three/webgpu'
import type { ActionPose } from './combat.ts'
import { cityStroke, finishes, type Form } from './city-sword.ts'

const { sin, cos, PI } = Math
const { smoothstep, lerp } = T.MathUtils

// All distances are measured from the centre of the fist. +Z follows the edge.
// An octagonal profile lets a very thin blade keep its bevel at game scale.
function sword(future: boolean, citySword: boolean) {
  const weapon = new T.Group()
  const xyz: number[] = [],
    rgb: number[] = [],
    index: number[] = []
  const brass = 0xe8b068,
    black = 0x232030,
    jade = 0x3aa48b
  const ice = 0x73fff5,
    red = 0xff5538
  function loft(colors: number[], sections: [z: number, width: number, depth: number, offset?: number][]) {
    const part = xyz.length / 3
    for (const [i, [z, width, depth, offset = 0]] of sections.entries()) {
      for (let j = 0; j < 8; j++) {
        const a = (j * PI) / 4
        const n = xyz.length / 3,
          next = part + i * 8 + ((j + 1) % 8)
        xyz.push(offset + cos(a) * width, sin(a) * depth, z)
        const c = new T.Color(colors[j % colors.length])
        rgb.push(c.r, c.g, c.b)
        if (i) index.push(n - 8, next - 8, next, n - 8, next, n)
      }
    }
  }
  function mesh(lit: boolean) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geo.setIndex(index.slice())
    geo.computeVertexNormals()
    const mat = lit
      ? new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48 })
      : new T.MeshBasicMaterial({ vertexColors: true })
    const part = new T.Mesh(geo, mat)
    part.castShadow = true
    weapon.add(part)
    xyz.length = rgb.length = index.length = 0
    return part
  }
  loft(
    [black],
    [
      [-0.12, 0.021, 0.021],
      [0.096, 0.02, 0.02],
    ],
  )
  loft(
    [future ? red : brass],
    [
      [-0.13, 0, 0],
      [-0.127, 0.03, 0.03],
      [-0.099, 0.026, 0.026],
    ],
  )
  if (future) {
    loft(
      [black, 0x667486],
      [
        [0.061, 0.034, 0.028],
        [0.074, 0.11, 0.027, -0.014],
        [0.118, 0.056, 0.022, 0.013],
      ],
    )
    loft(
      [ice],
      [
        [0.084, 0.101, 0.028, -0.01],
        [0.095, 0.09, 0.027, -0.004],
      ],
    )
  } else {
    loft(
      [brass, 0xf7da96],
      [
        [0.068, 0.034, 0.025],
        [0.1, 0.119, 0.034],
        [0.125, 0.112, 0.021],
        [0.115, 0, 0],
      ],
    )
    loft(
      [jade, brass],
      [
        [0.056, 0, 0],
        [0.091, 0.035, 0.041],
        [0.14, 0.032, 0.016],
      ],
    )
  }
  if (citySword) {
    // Twin swept wings and a jade-studded pommel echo the embroidered
    // mantle. The sheathed copy shares the exact same hilt geometry.
    for (const side of [-1, 1]) {
      loft(
        [brass, 0xffe8a1, 0xb25c21],
        [
          [0.089, 0.036, 0.022, side * 0.058],
          [0.118, 0.043, 0.027, side * 0.094],
          [0.14, 0.02, 0.017, side * 0.117],
          [0.168, 0, 0, side * 0.14],
        ],
      )
    }
    loft(
      [0x1c615f, 0xb3ffe9],
      [
        [-0.161, 0, 0],
        [-0.136, 0.029, 0.027],
        [-0.116, 0, 0],
      ],
    )
    for (const z of [-0.086, -0.064, 0.047]) {
      loft(
        [brass],
        [
          [z, 0.023, 0.023],
          [z + 0.009, 0.024, 0.024],
        ],
      )
    }
    loft(
      [brass, 0x283649],
      [
        [0.108, 0.042, 0.026],
        [0.158, 0.035, 0.019],
        [0.213, 0, 0],
      ],
    )
  }
  const handle = mesh(true)
  // The jian has two cool steel facets and a white cutting edge. The courier's
  // offset emitter frames a luminous channel ending in a clipped point.
  if (future) {
    loft(
      [0xeaffff, ice, 0x077889, 0x101930, ice, 0x101930, 0x077889, ice],
      [
        [0.104, 0.052, 0.022],
        [0.22, 0.045, 0.02, 0.013],
        [0.842, 0.034, 0.016, 0.032],
        [0.965, 0, 0, 0.069],
      ],
    )
  } else {
    loft(
      [0xffffff, 0x839ca9, 0xf9fcff, 0xb8d8d7],
      [
        [0.108, 0.035, 0.013],
        [0.19, 0.029, 0.012],
        [0.817, 0.022, 0.01],
        [0.92, 0, 0],
      ],
    )
  }
  if (citySword) {
    // A raised fuller with a jade-to-silver spine, visible on either
    // side of the blade. Scale it with the edge during the draw.
    loft(
      [0xbafcf4, 0x2c8d89, 0x6ac8bd, 0x216574],
      [
        [0.153, 0.015, 0.017],
        [0.221, 0.017, 0.017],
        [0.36, 0.014, 0.015],
        [0.69, 0.01, 0.011],
        [0.735, 0, 0],
      ],
    )
    for (const z of [0.21, 0.259]) {
      loft(
        [brass, 0xffdd91],
        [
          [z - 0.021, 0, 0],
          [z, 0.016, 0.021],
          [z + 0.021, 0, 0],
        ],
      )
    }
  }
  const edge = mesh(false)
  edge.position.z = 0.1
  edge.geometry.translate(0, 0, -0.1)
  return { weapon, handle, edge }
}

// Body in hero space, then arm direction, elbow flexion and the blade's
// independent line of travel. The arm leads the point through the target.
const guard: Form = [0.18, 0.094, 0.12, -0.46, 1.19, 0.46, 0.56]
const draw: Form = [0.46, 0.18, 1.27, -0.66, 1.3, 0.04, 0.15]
const evade: Form = [-0.38, 0.78, -2.27, -0.63, 0.38, -2.89, -0.34]
const recoil: Form = [-0.54, -0.22, -1.26, -0.52, 0.94, -1.8, 0.19]
// Forehand, returning cut, descending diagonal. The middle sample is contact.
const cuts: [Form, Form, Form][] = [
  [
    [-0.57, 0.05, -1.25, 0.02, 0.92, -2.06, 0.6],
    [0.44, 0.32, 0.3, -0.21, 0.32, 0.015, -0.035],
    [0.94, 0.19, 1.37, -0.54, 0.72, 1.98, -0.39],
  ],
  [
    [0.82, 0.22, 1.33, -0.51, 0.95, 2.04, -0.12],
    [0.2, 0.28, -0.04, -0.25, 0.37, 0.15, 0.025],
    [-0.67, 0.07, -1.25, -0.03, 0.48, -2.15, 0.32],
  ],
  [
    [-0.4, -0.06, -1.1, 0.79, 1.25, -2.3, 1.04],
    [0.41, 0.43, 0.27, -0.14, 0.28, 0.02, -0.08],
    [0.72, 0.52, 0.98, -0.71, 0.46, 1.15, -0.69],
  ],
]

function stroke(out: Form, combo: number, t: number, city = false) {
  if (city) {
    cityStroke(out, combo, t)
    return smoothstep(t, 0, 0.2) * (1 - smoothstep(t, 0.61, 1))
  }
  const [from, hit, end] = cuts[combo]
  const s = smoothstep(t, 0.2, 0.6)
  const weight = smoothstep(t, 0, 0.19) * (1 - smoothstep(t, 0.64, 1))
  for (let i = 0; i < out.length; i++) {
    const arch = hit[i] - (from[i] + end[i]) * 0.5
    out[i] = lerp(guard[i], lerp(from[i], end[i], s) + 4 * s * (1 - s) * arch, weight)
  }
  return weight
}

// A fading, tapered strip with a bright hairline at the point. Sample the same
// stroke as the joints rather than storing past frames, so switching worlds or
// pausing on impact doesn't lose the arc or connect unrelated sword poses.
function trail(
  root: T.Group,
  future: boolean,
  sample: (f: Form) => void,
  grip: T.Vector3,
  axis: T.Vector3,
  mounted?: T.Quaternion,
) {
  const count = 24
  const bands = [0, 0.56, 0.69, 0.736, 0.9, 0.95, 1]
  const alpha = [0, 0.16, 0.29, 0.66, 0.78, 1, 0]
  const tint = new T.Color(future ? 0x02f5ff : 0xffab43)
  const hot = new T.Color(future ? 0xeaffff : 0xfffee0)
  const pos = new T.BufferAttribute(new Float32Array((count + 1) * bands.length * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const colors: number[] = [],
    index: number[] = []
  for (let i = 0; i <= count; i++) {
    for (let j = 0; j < bands.length; j++) {
      const a = i * bands.length + j,
        b = a + bands.length
      const c = j === 5 || j === 3 ? hot : tint
      colors.push(c.r, c.g, c.b, alpha[j] * (1 - i / count) ** 0.8)
      if (i < count && j) index.push(a - 1, b - 1, a, b - 1, b, a)
    }
  }
  const geo = new T.BufferGeometry().setIndex(index)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  const mat = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
  })
  mat.forceSinglePass = true
  const ribbon = new T.Mesh(geo, mat)
  ribbon.frustumCulled = ribbon.visible = false
  root.add(ribbon)
  const point = new T.Vector3()
  const origin = new T.Vector3(),
    inverse = new T.Quaternion()
  const sampleForm: Form = [...guard]
  return (t: number, combo: number, reduced: boolean, extension = 0) => {
    ribbon.visible = t > 0.205 && t < 0.74
    if (!ribbon.visible) return
    mat.opacity = (reduced ? 0.35 : 1) * smoothstep(t, 0.205, 0.31) * (1 - smoothstep(t, 0.54, 0.74))
    const head = Math.min(t, 0.6)
    const span = Math.min(head - 0.2, reduced ? 0.09 : 0.245)
    // The city adds turns, leaps and somersaults after the weapon solve.
    // Anchor the strip to the actual sword so these overlays also move it.
    if (mounted) {
      origin.copy(grip)
      inverse.copy(mounted).invert()
    }
    for (let i = 0; i <= count; i++) {
      const u = i / count
      stroke(sampleForm, combo, head - span * u, !!mounted)
      sample(sampleForm)
      if (mounted) {
        grip.sub(origin).applyQuaternion(inverse)
        axis.applyQuaternion(inverse)
      }
      for (let j = 0; j < bands.length; j++) {
        const radius = 1 - (1 - bands[j]) * (1 - u ** 1.5)
        point
          .copy(grip)
          .addScaledVector(axis, 0.23 + radius * (mounted ? 0.69 + extension : future ? 0.74 : 0.7))
        pos.setXYZ(i * bands.length + j, point.x, point.y, point.z)
      }
    }
    pos.needsUpdate = true
  }
}

// Transfer weight over the planted feet. Keep the gait's knee plane and sole
// rotation, solving only the change in bearing and flexion. From a standstill
// the leading foot steps out, plants before contact, then steps back.
function transfer(joints: T.Object3D[], city: boolean) {
  const hip = joints[0]
  const socket = new T.Vector3(),
    position = new T.Vector3(),
    ray = new T.Vector3(),
    aim = new T.Vector3()
  const rotation = new T.Quaternion(),
    inverse = new T.Quaternion(),
    sole = new T.Quaternion()
  const turn = new T.Quaternion(),
    flex = new T.Quaternion(),
    hinge = new T.Vector3(1, 0, 0)
  return (x: number, drop: number, advance: number, yaw: number, step: number, lift: number) => {
    position.copy(hip.position)
    rotation.copy(hip.quaternion)
    hip.position.x += x
    hip.position.y -= drop
    hip.position.z += advance
    hip.rotation.y += yaw
    inverse.copy(hip.quaternion).invert()
    for (const i of [3, 9]) {
      const thigh = joints[i],
        knee = joints[i + 1],
        foot = joints[i + 2]
      ray
        .copy(foot.position)
        .applyQuaternion(knee.quaternion)
        .add(knee.position)
        .applyQuaternion(thigh.quaternion)
        .applyQuaternion(rotation)
      aim.copy(thigh.position).applyQuaternion(rotation).add(position).add(ray)
      // Fade the planted step out as a passing foot comes level. A binary
      // lead-foot test shifts the boot 19 cm in one frame on a short pivot.
      const lead = city ? smoothstep(aim.z, 0, 0.11) : Number(aim.z > 0.01)
      aim.x += (i === 3 ? -0.052 : 0.052) * step * lead
      aim.y += lift * lead
      aim.z += 0.19 * step * lead
      aim.sub(hip.position).sub(socket.copy(thigh.position).applyQuaternion(hip.quaternion))
      const half = Math.acos(Math.min(1, aim.length() / (knee.position.length() + foot.position.length())))
      turn.setFromUnitVectors(ray.normalize(), aim.normalize())
      flex.setFromAxisAngle(hinge, knee.rotation.x * 0.5 - half)
      sole.copy(rotation).multiply(thigh.quaternion).multiply(knee.quaternion).multiply(foot.quaternion)
      thigh.quaternion.premultiply(rotation).premultiply(turn).multiply(flex).premultiply(inverse)
      knee.rotation.x = 2 * half
      foot.quaternion
        .copy(hip.quaternion)
        .multiply(thigh.quaternion)
        .multiply(knee.quaternion)
        .invert()
        .multiply(sole)
    }
  }
}

export function equip(root: T.Group, joints: T.Object3D[], future: boolean, city = false) {
  const citySword = city && !future
  const [hip, , head, , , , arm, fore, hand, , , , left, leftFore] = joints
  const spine = head.parent!
  const { weapon, handle, edge } = sword(future, citySword)
  const sheathed = handle.clone()
  if (!future) {
    const direction = new T.Vector3(0.098, -0.5, -0.838).normalize()
    sheathed.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), direction)
    sheathed.position.set(0.183, 0.098, 0.094).addScaledVector(direction, -0.1)
    hip.add(sheathed)
  }
  weapon.position.set(0.01, -0.012, 0.008)
  hand.add(weapon)
  const shift = transfer(joints, citySword)
  const form: Form = [...guard]
  const sheathing: Form = [...guard]
  const angle = new T.Euler(0, 0, 0, 'YXZ')
  const torso = new T.Quaternion(),
    upper = new T.Quaternion(),
    elbow = new T.Quaternion()
  const blade = new T.Quaternion(),
    local = new T.Quaternion()
  const grip = new T.Vector3(),
    axis = new T.Vector3(),
    delta = new T.Vector3()
  let upswing = 0,
    bank = 0,
    drawTwist = 0,
    carried = 1

  // Forward kinematics in root space. The forearm rotates the thumb toward
  // the cutting plane as the wrist turns over, independently of shoulder yaw.
  function pose(frame: Form) {
    const [twist, lean, aim, lift, bend, yaw, rise] = frame
    torso.setFromEuler(angle.set(lean, twist, -twist * 0.115))
    upper.setFromEuler(angle.set(-PI * 0.5 - lift - upswing * 0.86, aim, 0))
    // Open the elbow to the outside, especially when reaching across to draw.
    upper.multiply(local.setFromEuler(angle.set(0.53 * bend, drawTwist + 0.31 * bend, 0)))
    elbow.setFromEuler(angle.set(-bend, 0.89 * sin(yaw - aim), 0, 'XYZ'))
    angle.order = 'YXZ'
    blade.setFromEuler(angle.set(-rise - upswing, yaw, bank))
    axis.set(future ? 0.071 : 0, 0, 1).applyQuaternion(blade)
    grip
      .copy(arm.position)
      .applyQuaternion(torso)
      .add(hip.position)
      .add(spine.position)
      .add(delta.copy(fore.position).applyQuaternion(upper))
      .add(
        delta
          .copy(weapon.position)
          .applyQuaternion(hand.quaternion)
          .add(hand.position)
          .applyQuaternion(elbow)
          .applyQuaternion(upper),
      )
  }

  const drawArc = trail(citySword ? weapon : root, future, pose, grip, axis, citySword ? blade : undefined)
  return (
    { strike, combo, dash, hurt, ready }: ActionPose,
    reduced: boolean,
    moving = 0,
    grounded = true,
    pitch = 0,
    extension = 0,
  ) => {
    const raise = smoothstep(strike, 0.08, 0.39) * (1 - smoothstep(strike, 0.44, 0.76))
    upswing = pitch * raise
    const hit = hurt >= 0,
      dodge = !hit && dash >= 0,
      slash = !hit && !dodge && strike >= 0
    const cutting = citySword && slash
    // When drawing from a run, ease out of the existing arm swing for the
    // first few frames. An already drawn blade stays out through the combo.
    if (!cutting) carried = ready
    else if (strike >= 0.19) carried = 1
    const entry = cutting ? smoothstep(strike, 0, 0.19) : 1
    const drawTime = slash ? lerp(carried, 1, entry) : ready
    const interrupted = cutting && carried > 0 && carried < 1
    const pull = smoothstep(drawTime, 0.3, 0.92)
    const hold = smoothstep(drawTime, 0, 0.31)
    weapon.visible = drawTime > 0.3
    sheathed.visible = !weapon.visible
    hand.rotation.x = 0.29 * pull
    edge.scale.z = Math.max(0.002, future ? pull : smoothstep(pull, 0.09, 0.83))
    if (future) weapon.scale.setScalar(0.5 + 0.5 * pull)
    drawTwist = slash || (!weapon.visible && (hit || dodge)) ? 0 : (1 - pull) * 0.86
    if (interrupted) drawTwist = 0.86 * (1 - pull) * (1 - entry)
    bank = slash && combo === 2 && !citySword ? -0.28 : future ? 0.42 : -0.24
    if (!slash) drawArc(-1, combo, reduced)
    if (!hit && !dodge && !slash && !hold) return

    const peak = hit
      ? smoothstep(hurt, 0, 0.15) * (1 - smoothstep(hurt, 0.19, 1))
      : dodge
        ? smoothstep(dash, 0, 0.19) * (1 - smoothstep(dash, 0.56, 1))
        : slash
          ? stroke(form, combo, strike, citySword)
          : 0
    if (!slash) {
      const rest = citySword ? finishes[combo] : guard
      for (let i = 0; i < form.length; i++) {
        const base = lerp(draw[i], rest[i], pull)
        form[i] = lerp(base, hit ? recoil[i] : evade[i], peak)
      }
      if (!future && !hit && !dodge) {
        // The exposed steel first points into the mouth of the scabbard,
        // then turns forward as the wrist clears the opposite hip.
        const turn = smoothstep(pull, 0, 0.95)
        form[5] = lerp(3.025 + hip.rotation.y, rest[5], turn)
        form[6] = lerp(-0.535, rest[6], turn)
      }
      if (citySword) for (let i = 0; i < form.length; i++) sheathing[i] = form[i]
    } else if (interrupted) {
      // A late second tap can interrupt the return to the scabbard. Start
      // at the exact wrist angle instead of teleporting to the low guard.
      for (let i = 0; i < form.length; i++) form[i] = lerp(sheathing[i], form[i], entry)
    }
    const reach = slash
      ? smoothstep(strike, cutting ? 0.12 : 0.16, 0.4) * (1 - smoothstep(strike, 0.5, 0.94))
      : 0
    const drive = reach * (combo === 2 ? 1.28 : 1)
    const weight = cutting ? lerp(smoothstep(carried, 0, 0.31), 1, entry) : Math.max(hold, peak)
    const [twist, lean] = form
    if (peak > 0) {
      const plant = slash ? smoothstep(strike, 0.08, 0.34) * (1 - smoothstep(strike, 0.68, 0.99)) : 0
      const stationary = cutting && !grounded ? 0 : 1 - smoothstep(moving, 0.02, 0.52)
      const step = plant * stationary
      // A running stride already brings the pelvis forward. Preserve its
      // natural height and toe-off instead of adding a second deep lunge.
      const load = cutting ? lerp(0.4, 1, stationary) : 1
      const wind = cutting
        ? (combo === 1 ? -0.09 : 0.09) * smoothstep(strike, 0.12, 0.32) * (1 - smoothstep(strike, 0.32, 0.5))
        : 0
      shift(
        twist * 0.044 * peak * load,
        ((dodge ? 0.157 : 0.043) * peak + 0.04 * drive) * load + 0.027 * step,
        (0.089 * drive + (dodge ? 0.105 : hit ? -0.057 : -0.022) * peak) * load + 0.063 * step,
        (twist * peak * 0.26 + wind) * load,
        step,
        0.043 * sin(PI * plant) * stationary,
      )
    }
    pose(form)
    const body = weight * (0.46 + 0.54 * peak)
    spine.quaternion.slerp(local.copy(hip.quaternion).invert().multiply(torso), body)
    head.quaternion.slerp(local.setFromEuler(angle.set(-lean * 0.69, -twist * 0.82, 0.02)), body)
    // Keep the free hand tucked while winding up. When the sword crosses
    // the body it must stay clear even between the forehand and backhand.
    const counter =
      citySword && !hit && !dodge
        ? lerp(
            0.67 * smoothstep(form[2], -0.91, 0.98),
            combo === 1
              ? 0.86 - 0.66 * smoothstep(strike, 0.21, 0.68)
              : 0.21 + 0.68 * smoothstep(strike, 0.14, 0.58),
            peak,
          )
        : peak
    const balance = weight * (0.68 + 0.32 * counter)
    left.quaternion.slerp(
      local.setFromEuler(
        angle.set(-0.31 + counter * (hit ? -0.52 : dodge ? -0.93 : 1.34), -0.16, 0.65 + 0.14 * counter),
      ),
      balance,
    )
    leftFore.quaternion.slerp(
      local.setFromEuler(
        angle.set(-1.8 + (dodge ? 0.15 : 1.29) * counter, 0, -0.6 + (dodge ? -0.35 : 0.47) * counter),
      ),
      balance,
    )

    torso.copy(hip.quaternion).multiply(spine.quaternion)
    arm.quaternion.slerp(local.copy(torso).invert().multiply(upper), weight)
    fore.quaternion.slerp(elbow, weight)
    weapon.quaternion
      .copy(torso)
      .multiply(arm.quaternion)
      .multiply(fore.quaternion)
      .multiply(hand.quaternion)
      .invert()
      .multiply(blade)
    if (slash) drawArc(strike, combo, reduced, extension * raise)
  }
}
