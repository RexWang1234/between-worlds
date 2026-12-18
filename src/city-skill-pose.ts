import * as T from 'three/webgpu'
import type { ActionPose } from './combat.ts'
import type { sidearm } from './city-sidearm.ts'
import { skillDefs, type SkillCast } from './city-skills.ts'

const { smoothstep, lerp } = T.MathUtils
const point = new T.Vector3()
const turn = new T.Quaternion()
const up = new T.Vector3(0, 1, 0)
const armPose = new T.Quaternion()
const angles = new T.Euler(0, 0, 0, 'YXZ')

// Turn about the support ankle in actor space.
// Ease the pivot toward the centre while running to preserve the stride.
function pivot(joints: T.Object3D[], yaw: number, moving: number) {
  const [hip, , , thigh, knee, boot] = joints
  point
    .copy(boot.position)
    .applyQuaternion(knee.quaternion)
    .add(knee.position)
    .applyQuaternion(thigh.quaternion)
    .add(thigh.position)
    .applyQuaternion(hip.quaternion)
  turn.setFromAxisAngle(up, yaw)
  hip.quaternion.premultiply(turn)
  const weight = 1 - smoothstep(moving, 0.02, 0.54)
  hip.position.addScaledVector(point, weight)
  hip.position.addScaledVector(point.applyQuaternion(turn), -weight)
  // Lift the free boot through the turn. Set it back down on contact.
  const flex = 0.13 * Math.abs(yaw) * weight
  joints[9].rotateX(-flex)
  joints[10].rotateX(2 * flex)
  joints[11].rotateX(-flex)
}

// At a cancel the two attack clips may disagree by a whole arm span.
// Keep one fixed source pose through the handoff. Sampling the blended result
// again during hit-stop must never advance it or ease out the contact key.
function createTransition(joints: T.Object3D[]) {
  const hip = joints[0]
  const nodes = [...joints, joints[2].parent!]
  const weapon = joints[8].children.find((n) => n instanceof T.Group)
  if (weapon) nodes.push(weapon)
  const last = nodes.map((n) => n.quaternion.clone())
  const source = nodes.map((n) => n.quaternion.clone())
  const lastPos = hip.position.clone(),
    from = hip.position.clone()
  let previous: SkillCast | null = null,
    elapsed = Infinity,
    initialized = false
  return (cast: SkillCast | null, dt: number, active: boolean) => {
    if (!active) {
      initialized = false
      previous = null
      elapsed = Infinity
      return
    }
    if (initialized && cast !== previous) {
      for (let i = 0; i < nodes.length; i++) source[i].copy(last[i])
      from.copy(lastPos)
      elapsed = cast?.age ?? dt
    } else elapsed += dt
    previous = cast
    const seconds = cast ? Math.min(0.075, cast.contact * 0.54) : 0.06
    const mix = smoothstep(elapsed, 0, seconds)
    if (mix < 1) hip.position.lerp(from, 1 - mix)
    lastPos.copy(hip.position)
    for (let i = 0; i < nodes.length; i++) {
      const q = nodes[i].quaternion
      if (mix < 1) q.slerp(source[i], 1 - mix)
      last[i].copy(q)
    }
    initialized = true
  }
}

const transitions = new WeakMap<T.Object3D[], ReturnType<typeof createTransition>>()
export function handoff(joints: T.Object3D[], cast: SkillCast | null, dt: number, active: boolean) {
  let blend = transitions.get(joints)
  if (!blend) {
    if (!active) return
    blend = createTransition(joints)
    transitions.set(joints, blend)
  }
  blend(cast, dt, active)
}

// Sample only cast time, so a hit stop can hold the exact contact silhouette.
export function skillPose(
  joints: T.Object3D[],
  cast: SkillCast,
  reduced: boolean,
  moving: number,
  blade: (pose: ActionPose, reduced: boolean, moving: number, grounded: boolean) => void,
  side: ReturnType<typeof sidearm>,
): void {
  const { age, contact, kind } = cast
  const spin = kind === 'spin'
  const since = age - contact
  const end = skillDefs[kind].recovery
  const load = smoothstep(age, 0, contact * 0.62) * (1 - smoothstep(since, -0.065, 0))
  const follow = smoothstep(since, -0.063, 0.025) * (1 - smoothstep(since, 0.06, end - contact))
  const power = reduced ? 0.32 : 1
  const head = joints[2],
    spine = head.parent!

  if (kind === 'drop') {
    if (!cast.tech) {
      // Gather overhead, then accelerate the final third of the descent.
      // Let the sword hang low for one beat as the impact wave expands.
      const strike =
        since < 0
          ? (0.4 * age) / contact
          : since < 0.082
            ? lerp(0.4, 0.595, since / 0.082)
            : lerp(0.595, 1, smoothstep(since, 0.082, end - contact))
      blade({ strike, combo: 2, ready: 1, dash: -1, hurt: -1 }, reduced, moving, true)
      const lift = 0.16 * load * power
      spine.rotateX(-lift)
      head.rotateX(lift)
    } else {
      // Lift the off-hand above the visor to designate the target, then
      // snap down through shoulder height. Keep the pistol across the chest.
      const hold = smoothstep(age, 0, contact * 0.6) * (1 - smoothstep(since, 0.074, end - contact))
      const point = smoothstep(since, -0.076, 0.022)
      side.pose(Infinity, 0, -1, moving, reduced, 0, hold)
      const lean = (0.27 * follow - 0.21 * load) * power
      const twist = (0.3 * load - 0.4 * follow) * power
      spine.rotateX(lean)
      spine.rotateY(twist)
      head.rotateX(-0.8 * lean)
      head.rotateY(-0.9 * twist)
      joints[12].quaternion.slerp(
        armPose.setFromEuler(angles.set(lerp(-2.42, -1.44, point), 0.19, 0.28)),
        hold,
      )
      joints[13].quaternion.slerp(
        armPose.setFromEuler(angles.set(lerp(-0.67, -0.12, point), -0.28, -0.24)),
        hold,
      )
      joints[14].rotateX(-0.58 * follow)
    }
    return
  }

  if (!cast.tech) {
    // Match the sword solver's contact key, then let the wrist outrun
    // the shoulders on the follow-through. The backhand briefly holds its point.
    const strike = spin
      ? age < contact
        ? (0.4 * age) / contact
        : lerp(0.4, 1, since / (end - contact))
      : 0.4 * smoothstep(age, 0, contact) + 0.6 * smoothstep(since, 0.032, end - contact)
    blade({ strike, combo: spin ? 0 : 1, ready: 1, dash: -1, hurt: -1 }, reduced, moving, true)
    if (spin) {
      // Extend the blade's own 215° sweep into a complete circle.
      // Gather and unwind outside the fast part of the cut.
      if (!reduced) {
        const yaw =
          -1.43 * smoothstep(age, 0, 0.065) +
          1.43 * smoothstep(since, -0.079, -0.003) +
          1.35 * smoothstep(since, 0.003, 0.076) -
          1.35 * smoothstep(since, 0.076, 0.16)
        pivot(joints, yaw, moving)
      }
      const lean = power * (0.18 * load - 0.21 * follow)
      spine.rotateX(lean)
      head.rotateX(-lean)
    } else {
      spine.rotateX(-0.18 * load * power - 0.72 * cast.lift * follow)
      head.rotateX(0.14 * load * power)
      joints[12].rotateZ(0.38 * follow * power)
    }
    return
  }

  const hold = smoothstep(age, 0, contact * 0.86) * (1 - smoothstep(since, 0.087, end - contact))
  if (!spin) {
    // Lock the barrel to the rail at contact. Add a second, slower recoil
    // impulse behind the pistol's built-in wrist kick.
    const recoil = smoothstep(since, 0, 0.055) * (1 - smoothstep(since, 0.055, 0.176))
    side.pose(
      since < 0 ? Infinity : since,
      hold,
      -1,
      moving,
      reduced,
      cast.lift + power * (-0.32 * load + 0.19 * recoil),
    )
    return
  }

  // The pulse comes from the free palm. Fold the gun under the opposite
  // shoulder; drive the elbow first, then open the forearm and turn the palm up.
  side.pose(Infinity, 0, -1, moving, reduced, 0, hold)
  spine.rotateY((0.42 * load - 0.54 * follow) * power)
  spine.rotateX((0.34 * load - 0.12 * follow) * power)
  head.rotateY((-0.32 * load + 0.42 * follow) * power)
  head.rotateX((-0.21 * load + 0.11 * follow) * power)
  const reach = smoothstep(since, -0.09, 0.025)
  const extend = smoothstep(since, -0.063, 0.018)
  joints[12].quaternion.slerp(armPose.setFromEuler(angles.set(-0.43 - 1.11 * reach, 0.1, 0.53)), hold)
  joints[13].quaternion.slerp(
    armPose.setFromEuler(angles.set(-1.79 + 1.55 * extend, 0, -0.79 * (1 - extend))),
    hold,
  )
  joints[14].rotateZ(1.34 * follow * power)
}
