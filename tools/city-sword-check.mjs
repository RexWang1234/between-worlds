// node --experimental-strip-types tools/city-sword-check.mjs
// Replay the shipped skeleton without WebGL, sampling at or above 120 Hz.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Line3, Vector3 } from 'three/webgpu'
import { bindSwordsman } from '../src/courier.ts'
import { DEFAULT_LAB, Locomotion } from '../src/locomotion.ts'
import { equip } from '../src/weapons.ts'

const bytes = await readFile(new URL('../public/actors/swordsman.glb', import.meta.url))
const actor = bindSwordsman(
  await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  ),
)
const { root, joints } = actor
const blade = equip(root, joints, false, true)
const weapon = joints[8].children.find((n) => n.isGroup)
const trail = weapon.children.find((n) => n.material?.transparent)
const gait = new Locomotion(),
  at = new Vector3(),
  dir = new Vector3()
let time = 0,
  count = 0
const sample = (i) => joints[i].getWorldPosition(new Vector3())
const render = (combo, strike, ready = 1, air = false) => {
  const action = { ready, combo, strike, dash: -1, hurt: -1 }
  actor.update(time, gait, 1, DEFAULT_LAB, () => {
    blade(action, false, gait.moving, !air)
    if (air) {
      // The city applies a spin after equipping the weapon.
      joints[0].rotateY(strike * Math.PI * 2)
      joints[0].rotateZ(0.24)
    }
  })
  root.updateMatrixWorld(true)
  const tip = weapon.localToWorld(new Vector3(0, 0, 0.92))
  if (strike > 0.23 && strike < 0.6) {
    assert.ok(trail.visible)
    const edge = new Vector3().fromBufferAttribute(trail.geometry.attributes.position, 6)
    assert.ok(trail.localToWorld(edge).distanceTo(tip) < 1e-5, 'Sword and trail separated')
  }
  return tip
}
const advance = (dt) => {
  time += dt
  gait.advance(at, dir, 'run', dt, DEFAULT_LAB, (delta) => {
    at.add(delta)
    return delta
  })
}
for (const speed of [0, 0.36, 1]) {
  gait.reset(0)
  dir.set(0, 0, speed)
  for (let i = 0; i < 80; i++) advance(1 / 120)
  render(0, -1, 0)
  const idle = sample(8)
  render(0, 0)
  assert.ok(sample(8).distanceTo(idle) < 1e-6, 'Hand snapped out of the running cycle')
  const times = [0.32, 0.34, 0.45]
  for (const [combo, seconds] of times.entries()) {
    const frames = Math.ceil((120 * seconds) / 5) * 5 // include the exact 40% contact phase
    let previous
    for (let i = 0; i <= frames; i++) {
      const phase = i / frames
      if (i) advance(seconds / frames)
      const tip = render(combo, phase)
      count++
      if (weapon.visible) {
        const line = new Line3(sample(8), tip)
        for (const joint of [1, 2, 14]) {
          const point = sample(joint)
          const gap = line.closestPointToPoint(point, true, new Vector3()).distanceTo(point)
          assert.ok(gap > 0.19, 'Blade crossed ' + joints[joint].name)
        }
        assert.ok(tip.y > 0.11, 'Blade passed through the street')
      }
      if (phase === 0.4) {
        assert.ok(Math.abs(tip.x) < 0.08 && tip.z > 1.65, 'Strike missed its heading at contact')
        if (!speed) {
          assert.ok(Math.abs(sample(5).y - 0.102) < 0.002, 'Rear foot floated on impact')
          assert.ok(sample(11).z > 0.28, 'Lead foot failed to plant')
        }
        // A held hit-stop must not compound the lunge or hand roll.
        const held = joints.map((j) => j.matrixWorld.clone())
        render(combo, phase)
        held.forEach((m, n) => assert.ok(m.equals(joints[n].matrixWorld)))
        // Facing is supplied by the city. A late turn must carry both the
        // grip and the visible arc, even if the contact phase is frozen.
        for (const angle of [-Math.PI / 2, Math.PI / 2, Math.PI]) {
          root.rotation.y = angle
          const turned = render(combo, phase)
          const forward = new Vector3(Math.sin(angle), 0, Math.cos(angle))
          assert.ok(turned.dot(forward) > 1.65, 'Sword stuck at previous heading')
        }
        root.rotation.y = 0
        render(combo, phase)
      }
      if (previous) {
        joints.forEach((joint, j) =>
          assert.ok(joint.quaternion.angleTo(previous[j]) < 0.48, 'Single-frame joint pop in ' + joint.name),
        )
      }
      previous = joints.map((j) => j.quaternion.clone())
    }
    const end = render(combo, 1)
    assert.ok(render(combo, -1).distanceTo(end) < 1e-6, 'Paused combo changed guard')
    assert.ok(render((combo + 1) % 3, 0).distanceTo(end) < 1e-6, 'Blade jumped at the combo boundary')
  }
  // A tap after the combo window ends starts a new forehand. The scabbard
  // animation may be halfway through on either side of the visibility swap.
  for (const combo of [0, 1, 2]) {
    for (const ready of [0.92, 0.61, 0.32, 0.28, 0.15]) {
      const sheath = render(combo, -1, ready)
      assert.ok(render(0, 0).distanceTo(sheath) < 1e-6, 'Interrupted draw snapped to guard')
    }
  }
}
for (let i = 0; i < 48; i++) {
  root.rotation.y = i * 0.18
  render(0, i / 48, 1, true)
}
console.log(
  count,
  'city sword frames passed, including contact, guard transitions and airborne trail alignment',
)
