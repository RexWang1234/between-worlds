// Replay all three casts against the shipped skeletons without a renderer.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector3 } from 'three/webgpu'
import { bindCourier, bindSwordsman } from '../src/courier.ts'
import { DEFAULT_LAB } from '../src/locomotion.ts'
import { CityRunner, cityPose } from '../src/city-motion.ts'
import { sidearm } from '../src/city-sidearm.ts'
import { equip } from '../src/weapons.ts'
import { skillDefs } from '../src/city-skills.ts'
import { handoff, skillPose } from '../src/city-skill-pose.ts'

const pos = (o) => o.getWorldPosition(new Vector3())
let frames = 0
for (const tech of [false, true]) {
  const name = tech ? 'courier' : 'swordsman'
  const bytes = await readFile(new URL('../public/actors/' + name + '.glb', import.meta.url))
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const actor = (tech ? bindCourier : bindSwordsman)(model)
  const { root, joints } = actor
  const blade = tech ? null : equip(root, joints, false, true)
  const side = tech ? sidearm(root, joints) : null
  const sword = tech ? null : joints[8].children.find((n) => n.isGroup)
  for (const [kind, def] of Object.entries(skillDefs))
    for (const reduced of [false, true])
      for (const speed of [0, 1]) {
        const runner = new CityRunner([])
        const { gait } = runner
        gait.reset(0)
        const dir = new Vector3(0, 0, speed)
        function step() {
          gait.advance(runner.position, dir, 'run', 1 / 120, DEFAULT_LAB, (delta) => {
            runner.position.add(delta)
            return delta
          })
        }
        for (let i = 0; i < 80; i++) step()
        function render(age, rest = false) {
          actor.update(age, gait, reduced ? 0.22 : 1, DEFAULT_LAB, () => {
            cityPose(joints, runner, tech, reduced)
            if (rest) {
              if (tech) side.pose(Infinity, 0, -1, gait.moving, reduced, 0)
              else
                blade(
                  {
                    strike: -1,
                    dash: -1,
                    hurt: -1,
                    ready: age > 0 ? 1 : 0,
                    combo: kind === 'spin' ? 0 : kind === 'drop' ? 2 : 1,
                  },
                  reduced,
                  gait.moving,
                  true,
                )
            } else skillPose(joints, { kind, tech, age, lift: 0, ...def }, reduced, gait.moving, blade, side)
          })
          root.updateMatrixWorld(true)
          frames++
        }
        render(0, true)
        const initial = pos(joints[8])
        let last,
          minY = 99,
          maxDelta = 0,
          sweep = []
        for (let i = 0; i <= Math.ceil(def.recovery * 120); i++) {
          if (i) step()
          const t = i === Math.round(def.contact * 120) ? def.contact : Math.min(def.recovery, i / 120)
          render(t)
          if (!i) assert.ok(pos(joints[8]).distanceTo(initial) < 0.001, 'wrist snap')
          const hand = pos(joints[8])
          if (last) maxDelta = Math.max(maxDelta, hand.distanceTo(last))
          last = hand
          const point = tech ? pos(side.muzzle) : sword.localToWorld(new Vector3(0, 0, 0.92))
          if (tech || sword.visible) {
            minY = Math.min(minY, point.y)
            const aim = point.clone().sub(hand)
            sweep.push(Math.atan2(aim.x, aim.z))
          }
          assert.ok(joints.every((j) => Math.abs(j.quaternion.length() - 1) < 1e-5))
          if (t === def.contact) {
            if (!speed) assert.ok(Math.abs(pos(joints[5]).y - 0.102) < 0.002, 'Rear boot slipped')
            if (!tech) {
              assert.ok(Math.abs(point.x) < 0.08 && point.z > 1.65, 'Sword missed its heading')
            } else if (kind === 'pierce') {
              assert.ok(side.muzzle.getWorldDirection(new Vector3()).z > 0.9999, 'Barrel misses the rail')
              assert.ok(point.distanceTo(new Vector3(0, 1.53, 1.02)) < 0.14, 'Gun offset')
            } else {
              assert.ok(pos(joints[14]).z > 0.56, 'Free hand stayed tucked at ' + kind)
            }
            const held = joints.map((j) => j.matrixWorld.clone())
            render(t)
            held.forEach((m, n) => assert.ok(m.equals(joints[n].matrixWorld), 'drift on hit stop'))
          }
        }
        const endWrist = pos(joints[8])
        render(def.recovery, true)
        assert.ok(endWrist.distanceTo(pos(joints[8])) < 1e-5, 'Diverged from guard pose')
        assert.ok(minY > 0.1, 'Weapon penetrated the street')
        assert.ok(maxDelta < 0.38, 'Wrist discontinuity')
        if (!tech && kind === 'spin') {
          const span = Math.max(...sweep) - Math.min(...sweep)
          assert.ok(reduced ? span < 4 : span > 6, 'Unexpected spin arc')
        }
      }

  // Cancel attacks in mid-follow-through. The first frame of a new clip
  // must still be close to the last wrist position, even for opposing cuts.
  const runner = new CityRunner([])
  const dt = 1 / 120
  function sample(cast, delta) {
    actor.update(0, runner.gait, 1, DEFAULT_LAB, () => {
      if (cast) skillPose(joints, cast, false, 0, blade, side)
      else if (tech) side.pose(0.035, 1, -1, 0, false, 0)
      else blade({ strike: 0.55, dash: -1, hurt: -1, ready: 1, combo: 1 }, false, 0, true)
      handoff(joints, cast, delta, true)
    })
    root.updateMatrixWorld(true)
    frames++
    return [pos(joints[8]), pos(joints[14])]
  }
  let wrists = sample(null, dt)
  for (const name of ['spin', 'pierce', 'drop', null]) {
    const cast = name ? { kind: name, tech, lift: 0, age: 0, ...skillDefs[name] } : null
    const length = cast ? cast.contact + 0.085 : 0.09
    for (let i = 1; i * dt <= length; i++) {
      if (cast) cast.age = i * dt
      const here = sample(cast, dt)
      const weaponPoint = tech ? pos(side.muzzle) : sword.localToWorld(new Vector3(0, 0, 0.92))
      assert.ok(weaponPoint.y > 0.1, 'Weapon clipped the street during the handoff')
      assert.ok(here[0].distanceTo(wrists[0]) < 0.38, 'Right wrist discontinuity')
      if (i === 1)
        here.forEach((v, j) => assert.ok(v.distanceTo(wrists[j]) < 0.13, 'Wrist pop entering ' + name))
      if (i === 3) {
        const paused = sample(cast, 0)
        paused.forEach((v, j) => assert.ok(v.distanceTo(here[j]) < 1e-8, 'Blend moved on pause'))
      }
      wrists = here
    }
  }
  handoff(joints, null, 0, false)
}
console.log(frames, 'skill poses checked')
