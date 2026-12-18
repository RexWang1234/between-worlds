import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bindCourier } from '../src/courier.ts'
import { DEFAULT_LAB } from '../src/locomotion.ts'
import { points, sites } from '../src/city-map.ts'
import { CityRunner, cityPose } from '../src/city-motion.ts'
import { rollPose } from '../src/city-roll.ts'
import { sidearm } from '../src/city-sidearm.ts'

const bytes = await readFile(new URL('../public/actors/courier.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
)
const actor = bindCourier(model)
const { joints, root } = actor
const { muzzle, pose } = sidearm(root, joints)
const pistol = muzzle.parent
const flash = muzzle.children[0]
const player = new CityRunner(sites)
const position = (o) => o.getWorldPosition(new T.Vector3())
const axis = () => muzzle.getWorldDirection(new T.Vector3())
const direction = new T.Vector3()
const right = joints[8],
  left = joints[14]
let frames = 0

function sample(time, age, aim, pitch, roll = -1, reduced = false) {
  actor.update(time, player.gait, 1, DEFAULT_LAB, () => {
    cityPose(joints, player, true, reduced)
    pose(age, aim, roll, player.gait.moving, reduced, pitch, player.grounded ? 0 : 1)
    rollPose(joints, roll, reduced)
  })
  root.updateMatrixWorld(true)
  frames++
  assert.ok(position(right).distanceTo(position(pistol)) < 0.016, 'hand attachment slipped')
  assert.ok(Math.abs(position(pistol).distanceTo(position(muzzle)) - muzzle.position.length()) < 1e-6)
  assert.ok(joints.every((j) => Math.abs(j.quaternion.length() - 1) < 1e-5))
  assert.ok(!flash.visible || (!reduced && roll < 0 && age < 0.075))
  if (aim === 1 && roll < 0) {
    const grip = position(right).distanceTo(position(left))
    assert.ok(grip > 0.07 && grip < 0.099, 'support wrist lost contact')
    const local = axis().applyQuaternion(root.quaternion.clone().invert())
    assert.ok(Math.abs(local.x) < 1e-5, 'muzzle yaw drift')
    if (age === 0 || age >= 0.145) {
      assert.ok(Math.abs(local.y - Math.sin(pitch)) < 1e-5, 'shot or recovery misses target elevation')
      assert.ok(Math.abs(local.z - Math.cos(pitch)) < 1e-5, 'gun points away from target')
    }
  }
}

for (const hz of [30, 60, 120, 144]) {
  player.reset(points[0].x, points[0].z, true)
  for (let n = 0; n < 3 * hz; n++) {
    const time = n / hz
    const yaw = 1.9 * time
    direction.set(Math.sin(yaw), 0, Math.cos(yaw))
    player.step(1 / hz, { direction, future: true, run: true, jump: n === hz, dive: false, dash: false })
    root.rotation.y = player.gait.angle
    const age = (n % Math.round(hz * 0.22)) / hz
    const pitch = 0.62 * Math.sin(time * 4)
    sample(time, Infinity, 0, 0)
    sample(time, age, 1, pitch)
    sample(time, age, 1, pitch, -1, true)
  }
}

player.reset(points[0].x, points[0].z, true)
root.rotation.y = 0
sample(0, 0, 1, 0)
assert.ok(flash.visible)
const start = position(muzzle)
sample(0, 0.034, 1, 0)
assert.ok(position(muzzle).y > start.y + 0.07 && position(muzzle).z < start.z - 0.03, 'missing recoil')
sample(0, 0.18, 1, 0)
assert.ok(!flash.visible && start.distanceTo(position(muzzle)) < 1e-5)

// Sample the complete muzzle path rather than only the key poses. Support
// arm and palm positions must stay continuous as the weapon comes up.
for (const pitch of [-0.6, 0, 0.6]) {
  let previous
  for (let n = 0; n <= 80; n++) {
    sample(0, Infinity, n / 80, pitch)
    const current = [position(muzzle), position(right), position(left)]
    if (previous) current.forEach((v, index) => assert.ok(v.distanceTo(previous[index]) < 0.05))
    previous = current
  }
}

// Check the outer ceramic trim as well as the weapon pivot against the floor.
let clearance = Infinity
const vertex = new T.Vector3()
const shell = pistol.children[0]
const vertices = shell.geometry.getAttribute('position')
for (let n = 0; n <= 360; n++) {
  sample(0, Infinity, 0, 0, n / 360)
  for (let j = 0; j < vertices.count; j++) {
    vertex.fromBufferAttribute(vertices, j).applyMatrix4(shell.matrixWorld)
    clearance = Math.min(clearance, vertex.y)
  }
}
assert.ok(clearance >= 0, 'weapon clips through ground')
console.log('Courier sidearm:', frames, 'poses, min roll clearance', Math.round(1000 * clearance), 'mm')
