// Exercise the loaded skin, action overlays, ponytail and cloth without a GPU.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Line3, Matrix4, Vector3 } from 'three/webgpu'
import { bindSwordsman } from '../src/courier.ts'
import { DEFAULT_LAB, Locomotion } from '../src/locomotion.ts'
import { equip } from '../src/weapons.ts'

const bytes = await readFile(new URL('../public/actors/swordsman.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
)
const actor = bindSwordsman(model)
const { root, joints } = actor
const pony = root.getObjectByName('Ponytail')
const robe = joints[0].children.find((n) => n.isMesh)
assert.ok(pony.isBone && pony.parent === joints[2])
assert.ok(robe, 'Missing robe on the pelvis')
const apply = equip(root, joints, false)
const cloth = robe.geometry.attributes.position
const local = new Matrix4(),
  pt = new Vector3(),
  q = new Vector3()
const segments = [3, 4, 9, 10].map((i) => ({ i, line: new Line3() }))
const frames = 48
// Check the planted lead foot, advancing attacks and full sprint.
for (const speed of [0, 0.27, 1]) {
  let minGap = Infinity,
    maxJump = 0
  for (const wind of [0, 1, 2]) {
    const gait = new Locomotion()
    const position = new Vector3(),
      dir = new Vector3()
    const lab = { ...DEFAULT_LAB, cloth: wind === 2 ? 1.5 : 1 }
    const previous = cloth.array.slice()
    // Turn through the wind while planting, attacking, dodging and recoiling.
    for (let i = 0; i < frames * 5 + 120; i++) {
      dir.set(Math.sin(i / 17), 0, Math.cos(i / 17)).multiplyScalar(speed)
      gait.advance(position, dir, 'run', 1 / 120, lab, (delta) => {
        position.add(delta)
        return delta
      })
      if (i < 120) continue
      root.rotation.y = gait.angle + i / 39
      const n = Math.floor((i - 120) / frames)
      const t = ((i - 120) % frames) / (frames - 1)
      const action = {
        ready: 1,
        combo: n % 3,
        strike: n < 3 ? t : -1,
        dash: n === 3 ? t : -1,
        hurt: n === 4 ? t : -1,
      }
      const tick = () => {
        actor.update(i / 120, gait, wind, lab, () => apply(action, false, gait.moving))
        root.updateMatrixWorld(true)
      }
      tick()
      // Replaying a paused frame must not reapply the hip shift or arm twist.
      if (i % frames === 0) {
        const expected = joints.map((j) => j.matrixWorld.clone())
        tick()
        expected.forEach((m, j) => assert.ok(m.equals(joints[j].matrixWorld), 'Accumulated pose on joint ' + j))
      }
      local.copy(joints[0].matrixWorld).invert()
      for (const { i, line } of segments) {
        joints[i].getWorldPosition(line.start).applyMatrix4(local)
        joints[i + 1].getWorldPosition(line.end).applyMatrix4(local)
      }
      for (let j = 0; j < cloth.count; j++) {
        pt.fromBufferAttribute(cloth, j)
        if (i > 120) maxJump = Math.max(maxJump, pt.distanceTo(q.fromArray(previous, j * 3)))
        if (pt.y >= 0) continue
        for (const { line } of segments)
          minGap = Math.min(minGap, line.closestPointToPoint(pt, true, q).distanceTo(pt))
      }
      previous.set(cloth.array)
    }
  }
  console.log(
    'Swordsman at speed ratio',
    speed,
    'minimum robe clearance from leg axis',
    minGap.toFixed(3),
    'm, peak cloth movement',
    maxJump.toFixed(3),
    'm/frame',
  )
  assert.ok(minGap > 0.09, 'A leg penetrated the robe')
  assert.ok(maxJump < 0.11, 'Robe snapped through a leg')
}
