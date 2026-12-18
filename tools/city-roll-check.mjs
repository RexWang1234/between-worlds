import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bindCourier } from '../src/courier.ts'
import { DEFAULT_LAB } from '../src/locomotion.ts'
import { ascent, sites, top } from '../src/city-map.ts'
import { CityRunner, cityPose } from '../src/city-motion.ts'
import { sidearm } from '../src/city-sidearm.ts'
import { rollPose } from '../src/city-roll.ts'
const bytes = await readFile(new URL('../public/actors/courier.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
)
const actor = bindCourier(model)
const gun = sidearm(actor.root, actor.joints)
const { joints, root } = actor
const mesh = root.getObjectByName('JacketMesh')
const ribbon = joints[2].parent.children.find((n) => n.isMesh)
const point = new Vector3()
const samples = joints.map(() => new Vector3())
function frame(player, p, reduced = false) {
  root.rotation.set(player.rollPitch, player.gait.angle, 0, 'XYZ')
  actor.update(p * 0.37, player.gait, reduced ? 0.22 : 1, DEFAULT_LAB, () => {
    cityPose(joints, player, true, reduced)
    gun.pose(Infinity, 0, p, player.gait.moving, reduced, 0)
    rollPose(joints, p, reduced)
  })
  root.updateMatrixWorld(true)
  joints.forEach((j, i) => samples[i].setFromMatrixPosition(j.matrixWorld))
}
function measure() {
  let lowest = Infinity,
    bone,
    trail = Infinity,
    head = Infinity
  for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
    const joint = mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)]
    if (point.y < lowest) {
      lowest = point.y
      bone = joint.name
    }
    if (joint === joints[2]) head = Math.min(head, point.y)
  }
  for (let i = 0; i < ribbon.geometry.attributes.position.count; i++) {
    point.fromBufferAttribute(ribbon.geometry.attributes.position, i).applyMatrix4(ribbon.matrixWorld)
    trail = Math.min(trail, point.y)
  }
  return { lowest, bone, head, trail }
}

// Sample 90 intervals across the 370 ms action. Use the shipped skinned
// mesh (including boots), not just the height of the joint pivots.
for (const reduced of [false, true]) {
  let min = 10,
    max = -10,
    crown = 10,
    muzzle = 10,
    trail = 10,
    knees = 10,
    hands = 10,
    turn = 0,
    rise = 0
  const touches = new Set()
  for (const heading of [null, 0, 0.5, 1, -0.5]) {
    const player = new CityRunner([])
    player.reset(0, 0, true)
    const direction =
      heading === null
        ? new Vector3()
        : new Vector3(Math.sin(Math.PI * heading), 0, Math.cos(Math.PI * heading))
    const input = { future: true, run: heading !== null, jump: false, dive: false, dash: false, direction }
    const dt = 0.37 / 90
    for (let i = 0; i < 150; i++) player.step(dt, input)
    let prev
    for (let i = 0; i <= 90; i++) {
      const p = i / 90
      if (i > 0) player.step(dt, { ...input, dash: i === 1 })
      if (i > 0 && i < 90) assert.ok(Math.abs(player.roll - p) < 1e-6, 'motion timer and pose must agree')
      frame(player, p, reduced)
      const stats = measure()
      min = Math.min(min, stats.lowest)
      max = Math.max(max, stats.lowest)
      crown = Math.min(crown, stats.head)
      muzzle = Math.min(muzzle, gun.muzzle.getWorldPosition(point).y)
      trail = Math.min(trail, stats.trail)
      knees = Math.min(knees, samples[4].distanceTo(samples[10]))
      hands = Math.min(hands, samples[4].distanceTo(samples[8]))
      touches.add(stats.bone)
      if (i === 36) assert.equal(samples[2].y < samples[0].y, !reduced, 'only the full roll should invert')

      if (prev) {
        for (let k = 0; k < joints.length; k++) turn = Math.max(turn, joints[k].quaternion.angleTo(prev.q[k]))
        rise = Math.max(rise, Math.abs(samples[0].y - prev.height))
      }
      prev = { q: joints.map((j) => j.quaternion.clone()), height: samples[0].y }
    }
  }
  assert.ok(min > -0.015 && max < 0.035, 'feet and rolling contacts stay on the ground')
  assert.ok(
    crown > (reduced ? 1 : 0.015) && muzzle > 0.05 && trail > 0,
    'head, weapon and ribbon clear the ground',
  )
  assert.ok(knees > 0.14 && hands > 0.11, 'knees remain separate and clear the weapon hand')
  assert.ok(turn < 0.29 && rise < 0.06, 'no frame-to-frame snap in the joints or pelvis')
  if (!reduced)
    for (const joint of ['LeftForeArm', 'LeftArm', 'Spine', 'RightFoot']) assert.ok(touches.has(joint), joint)
  console.log(
    (reduced ? 'Low dodge' : 'Shoulder roll') +
      ' · 455 frames · head clearance ' +
      (100 * crown).toFixed(1) +
      ' cm · muzzle clearance ' +
      (100 * muzzle).toFixed(1) +
      ' cm',
  )
}

// A sideways roll high on either side of a sloping roof. Sample actual
// vertices against the tiles, in the same coordinate frame as the renderer.
for (const side of [-1, 1]) {
  const runner = new CityRunner(sites)
  const roof = ascent[2]
  runner.reset(roof.x - 1, roof.z + side * 1.45, true)
  const direction = new Vector3(1, 0, 0)
  let worst = 0
  for (let i = 0; i < 44; i++) {
    runner.step(1 / 120, { future: true, run: false, jump: false, dive: false, dash: i === 0, direction })
    assert.equal(runner.surface, roof)
    frame(runner, runner.roll)
    if (runner.roll < 0.17 || runner.roll > 0.82) continue
    for (let v = 0; v < mesh.geometry.attributes.position.count; v++) {
      mesh.getVertexPosition(v, point).applyMatrix4(mesh.matrixWorld).add(runner.position)
      worst = Math.min(worst, point.y - top(roof, point.x, point.z))
    }
  }
  assert.ok(worst > -0.017, 'roll intersects roof by ' + -worst + 'm')
}
console.log('Roof roll · both slopes clear during palm, shoulder and back contacts')
