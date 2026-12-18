import * as T from 'three/webgpu'

// Evenly spaced keys across the dodge. Interpolate unwrapped angles first so
// quaternion blending never converts the middle of a roll into a reversal.
function track(...keys: number[]) {
  return (p: number) => {
    const time = p * (keys.length - 1)
    const i = Math.floor(time)
    const t = time - i
    const a = keys[i],
      b = keys[i + 1]
    const m = (b - (keys[i - 1] ?? a)) * 0.5
    const n = ((keys[i + 2] ?? b) - a) * 0.5
    return a + t * (m + t * (3 * (b - a) - 2 * m - n + t * (2 * (a - b) + m + n)))
  }
}

// Dive, left palm, shoulder, back, right boot, then push through the hips.
const pitch = track(0, 0.14, 0.52, 1.36, 2.52, 3.6, 4.63, 5.48, 6.08, 6.32, 6.28)
const bank = track(0, -0.15, -0.36, -0.69, -0.81, -0.57, -0.19, 0.11, 0.18, 0.11, 0)
const fold = track(0.28, 0.6, 0.91, 0.98, 0.92, 0.79, 0.68, 0.76, 0.84, 0.53, 0.3)
const curl = track(0, 0.04, 0.29, 0.65, 0.74, 0.48, 0.22, 0.08, 0.02, 0, 0)
const chin = track(-0.12, -0.18, 0.22, 0.72, 0.86, 0.86, 0.74, 0.37, -0.16, -0.35, -0.12)
const advance = track(0, 0.02, 0.03, 0, 0.02, 0.14, 0.12, -0.03, -0.09, -0.03, 0)
// Pelvis height in centimetres. Twice as many keys for hand and shoulder contact.
const height = track(95, 91, 84, 76, 69, 67, 60, 51, 42, 34, 25, 21, 17, 17, 31, 42, 52, 68, 82, 91, 95)

// The left hand braces before the shoulder turns under. The weapon hand
// stays in its retention pose, relative to the same rolling spine.
const reach = track(0, -0.52, -1.04, -1.32, -1.34, -0.79, -0.28, 0.44, 0.91, 0.76, 0.24)
const brace = track(-0.82, -0.61, -0.46, -1.37, -2.11, -2.25, -1.89, -1.11, -0.69, -0.46, -0.68)
const flare = track(0.19, 0.5, 0.39, 0.25, 0.19, 0.22, 0.39, 0.55, 0.54, 0.33, 0.18)
const rightHip = track(-0.75, -1.12, -0.98, -0.86, -0.91, -1.06, -1.21, -1.2, -1.13, -0.84, -0.42)
const leftHip = track(-0.24, -0.63, -0.64, -0.72, -1.18, -1.41, -1.42, -1.32, -1.19, -0.52, -0.24)
const rightKnee = track(0.79, 1.33, 1.94, 2.16, 2.39, 2.35, 2.12, 1.84, 1.92, 1.31, 0.62)
const leftKnee = track(0.66, 1.32, 1.55, 1.42, 1.98, 2.49, 2.54, 2.55, 2.41, 1.6, 0.78)
const rightToe = track(0.08, -0.21, 0.1, 0.45, 0.63, 0.64, 0.49, 0.13, -0.32, -0.22, 0.07)
const leftToe = track(-0.29, -0.35, 0.04, 0.47, 0.82, 0.88, 0.83, 0.77, 0.36, 0.08, -0.13)
const spread = track(0.09, 0.13, 0.13, 0.15, 0.14, 0.13, 0.13, 0.13, 0.12, 0.09, 0.08)
const rot = new T.Euler(0, 0, 0, 'ZXY')
const q = new T.Quaternion()
const target = new T.Vector3()

// Blend against the actual running stride at each end. A pair of rounded
// sole samples keeps either heel or toe planted independent of facing.
function bootHeight(joints: T.Object3D[], i: number) {
  const shin = joints[i + 1],
    foot = joints[i + 2]
  q.copy(joints[0].quaternion)
  let ankle = target.copy(joints[i].position).applyQuaternion(q).y
  q.multiply(joints[i].quaternion)
  ankle += target.copy(shin.position).applyQuaternion(q).y
  q.multiply(shin.quaternion)
  ankle += target.copy(foot.position).applyQuaternion(q).y
  q.multiply(foot.quaternion).invert()
  const up = target.set(0, 1, 0).applyQuaternion(q)
  return ankle - 0.062 * up.y - 0.033 * Math.abs(up.x) + Math.min(-0.058 * up.z, 0.152 * up.z) - 0.04
}

function plant(joints: T.Object3D[], weight: number) {
  const y = -Math.min(bootHeight(joints, 3), bootHeight(joints, 9))
  const hips = joints[0].position
  hips.y = T.MathUtils.lerp(hips.y, y, weight)
}

function turn(joint: T.Object3D, w: number, x: number, y = 0, z = 0, order: T.EulerOrder = 'ZXY') {
  joint.quaternion.slerp(q.setFromEuler(rot.set(x, y, z, order)), w)
}

export function rollPose(joints: T.Object3D[], progress: number, reduced: boolean): void {
  const p = progress
  if (!(p > 0 && p < 1)) return
  const hips = joints[0],
    head = joints[2],
    spine = head.parent!
  const w = T.MathUtils.smoothstep(p, 0, 0.16) * (1 - T.MathUtils.smoothstep(p, 0.81, 1))
  const support = T.MathUtils.smoothstep(w, 0, 0.35)
  if (reduced) {
    const low = w * (0.72 + 0.28 * Math.sin(p * Math.PI))
    turn(spine, low, 0.76, 0.09, -0.13)
    turn(head, low, -0.47)
    turn(joints[3], low, -1.22, 0, -0.12)
    turn(joints[4], low, 1.46)
    turn(joints[5], low, -0.24)
    turn(joints[9], low, -0.4, 0, 0.17)
    turn(joints[10], low, 1.59)
    turn(joints[11], low, 0.16)
    turn(joints[12], low, 0.89, 0, 0.46)
    turn(joints[13], low, -0.91)
    plant(joints, support)
    return
  }
  hips.position.lerp(target.set(-0.1 * bank(p), height(p) * 0.01, advance(p)), w)
  turn(hips, w, pitch(p), 0, bank(p))
  const twist = curl(p)
  turn(spine, w, fold(p), -0.31 * twist, twist)
  turn(head, w, chin(p), -0.57 * twist, 0.21 * twist)
  turn(joints[12], w, reach(p), -0.5 * twist, flare(p))
  turn(joints[13], w, brace(p), -0.38 * twist)
  turn(joints[14], w, 0.8 * twist)
  // Abduct before flexing the hip so neither knee folds into the pistol.
  turn(joints[3], w, rightHip(p), -0.11, -spread(p), 'XZY')
  turn(joints[4], w, rightKnee(p))
  turn(joints[5], w, rightToe(p))
  turn(joints[9], w, leftHip(p), 0.11, spread(p), 'XZY')
  turn(joints[10], w, leftKnee(p))
  turn(joints[11], w, leftToe(p))
  const contact = 1 - T.MathUtils.smoothstep(p, 0.2, 0.25) + T.MathUtils.smoothstep(p, 0.595, 0.625)
  if (contact > 0) plant(joints, contact * support)
}
