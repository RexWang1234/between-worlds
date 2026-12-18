// Convert two CMU takes to our in-place rig. The game uses +Z forward,
// +X anatomical left. Work in joint positions to discard BVH rest-axis offsets.
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js'
import { DEFAULT_LAB, Locomotion } from '../src/locomotion.ts'
import { landmarks } from '../src/courier-rig.ts'

const V = T.Vector3,
  Q = T.Quaternion
const down = new V(0, -1, 0),
  up = new V(0, 1, 0)
const { clamp } = T.MathUtils
const yaw = (left, right) => Math.atan2(right.z - left.z, left.x - right.x)
function take(file, start, end, offset) {
  const data = readFileSync(new URL('./motion/' + file + '.bvh', import.meta.url), 'utf8')
  const { skeleton, clip } = new BVHLoader().parse(data)
  const root = skeleton.bones[0]
  const mixer = new T.AnimationMixer(root)
  mixer.clipAction(clip).play()
  const dt = clip.tracks[0].times[1]
  const read = (frame) => {
    mixer.setTime(frame * dt)
    root.updateMatrixWorld()
    return Object.fromEntries(skeleton.bones.map((b) => [b.name, b.getWorldPosition(new V())]))
  }
  // Remove the path and distribute the loop closure over this stride.
  const first = read(start),
    last = read(end)
  const path = last.Hips.clone().sub(first.Hips)
  const heading = new Q().setFromAxisAngle(up, -Math.atan2(path.x, path.z))
  return (phase) => {
    const t = (phase + offset) % 1
    const p = read(start + (end - start) * t)
    for (const name of Object.keys(p)) {
      p[name].sub(first[name].clone().lerp(last[name], t)).add(first[name]).applyQuaternion(heading)
    }
    return p
  }
}

// Frame zero is a calibration pose. Walk starts at left heel contact;
// the run begins on the opposite foot and needs half a cycle of offset.
export function retarget(hero, fast) {
  const capture = fast ? take('09_01', 43, 131, 0.5) : take('02_01', 137, 269, 0)
  const pose = [...hero.joints, hero.joints[2].parent]
  const gait = new Locomotion()
  const position = new V(),
    forward = new V(0, 0, 1)
  const pace = fast ? 'run' : 'walk'
  const duration = (fast ? 2.93 : 1.8) / DEFAULT_LAB[pace]
  function step(t) {
    gait.advance(position, forward, pace, t, DEFAULT_LAB, (d) => {
      position.add(d)
      return d
    })
  }
  for (let i = 0; i < 240; i++) step(1 / 120)
  step((1 - gait.phase / (Math.PI * 2)) * duration)
  const count = 64
  const keys = Array.from({ length: count }, (_, i) => capture(i / count))
  const centerX = keys.reduce((sum, p) => sum + p.Hips.x, 0) / count
  const rotations = landmarks.map(() => [])
  const positions = [],
    times = []
  for (let i = 0; i < count; i++) {
    if (i) step(duration / count)
    hero.update(0, gait, 1, DEFAULT_LAB)
    const p = keys[i],
      hip = pose[0],
      spine = pose[15],
      head = pose[2]
    const mid = p.LeftUpLeg.clone().lerp(p.RightUpLeg, 0.5)
    const neck = p.Neck1.clone().sub(mid)
    const hipTurn = clamp(yaw(p.LeftUpLeg, p.RightUpLeg), -0.23, 0.23)
    const shoulderTurn = clamp(yaw(p.LeftArm, p.RightArm), -0.36, 0.36)
    const tilt = clamp(-Math.atan2(neck.x, neck.y), -0.105, 0.105)
    const pitch = clamp(Math.atan2(neck.z, neck.y), -0.05, 0.27) + (fast ? 0.137 : 0.07)
    const oldHip = hip.quaternion.clone()
    hip.rotation.set(0, hipTurn, 0)
    hip.position.x = clamp((p.Hips.x - centerX) * 0.056, -0.046, 0.046)
    spine.rotation.set(pitch, shoulderTurn - hipTurn, tilt, 'YXZ')
    const invChest = hip.quaternion.clone().multiply(spine.quaternion).invert()
    head.rotation.set(-pitch * 0.74 - 0.045, -shoulderTurn * 0.85, -tilt * 0.65, 'YXZ')
    for (const [side, j] of [
      ['Right', 3],
      ['Left', 9],
    ]) {
      // Retain the artist's full extension through toe-off. Carry the
      // actor's knee direction into that plane without moving the ankle.
      const thigh = pose[j],
        shin = pose[j + 1],
        foot = pose[j + 2]
      const worldFoot = oldHip
        .clone()
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .multiply(foot.quaternion)
      thigh.quaternion.premultiply(hip.quaternion.clone().invert().multiply(oldHip))
      const knee = p[side + 'Leg'].clone().sub(p[side + 'UpLeg'].clone().lerp(p[side + 'Foot'], 0.5))
      const pole = clamp(Math.atan2(knee.x, Math.max(knee.z, 2)), -0.24, 0.24)
      const axis = down
        .clone()
        .applyQuaternion(shin.quaternion)
        .add(down)
        .applyQuaternion(thigh.quaternion)
        .normalize()
      thigh.quaternion.premultiply(new Q().setFromAxisAngle(axis, -pole))
      foot.quaternion
        .copy(hip.quaternion)
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .invert()
        .multiply(worldFoot)

      // Solve elbow and wrist in the shoulder frame. Preserve the runner's
      // asymmetric backswing, leaving clearance for the jacket.
      const elbow = p[side + 'ForeArm']
      const upper = elbow
        .clone()
        .sub(p[side + 'Arm'])
        .normalize()
        .applyQuaternion(invChest)
      upper.x = (side === 'Right' ? -1 : 1) * clamp(Math.abs(upper.x), 0.125, 0.33)
      const arm = pose[j + 3],
        forearm = pose[j + 4]
      arm.quaternion.setFromUnitVectors(down, upper.normalize())
      const wrist = p[side + 'Hand']
        .clone()
        .sub(elbow)
        .normalize()
        .applyQuaternion(invChest)
        .applyQuaternion(arm.quaternion.clone().invert())
      const bend = clamp(Math.acos(clamp(-wrist.y, -1, 1)), 0.14, 2.19)
      const twist = clamp(Math.atan2(wrist.x, Math.max(0.01, wrist.z)), -0.82, 0.82)
      arm.rotateY(twist)
      forearm.rotation.set(-bend, 0, 0)
    }
    times.push((i * duration) / count)
    positions.push(...hip.position.toArray())
    pose.forEach((joint, j) => rotations[j].push(...joint.quaternion.toArray()))
  }
  times.push(duration)
  positions.push(...positions.slice(0, 3))
  const tracks = [new T.VectorKeyframeTrack('Hips.position', times, positions)]
  for (const [j, values] of rotations.entries()) {
    if ([1, 8, 14].includes(j)) continue
    values.push(...values.slice(0, 4))
    tracks.push(new T.QuaternionKeyframeTrack(landmarks[j] + '.quaternion', times, values))
  }
  return new T.AnimationClip(fast ? 'Run' : 'Walk', duration, tracks)
}
