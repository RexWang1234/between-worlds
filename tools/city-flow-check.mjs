import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bindCourier, bindSwordsman } from '../src/courier.ts'
import { equip } from '../src/weapons.ts'
import { DEFAULT_LAB } from '../src/locomotion.ts'
import { points, sites, ascent, extent } from '../src/city-map.ts'
import { CityRunner, cityPose, flowMoves } from '../src/city-motion.ts'

const north = new Vector3(0, 0, -1)
const idle = new Vector3()
function trial(index, tech, hz = 120) {
  const player = new CityRunner(sites)
  const start = points[index]
  player.reset(start.x, start.z, tech)
  const tricks = []
  player.onTrick = (name) => tricks.push(name)
  let peak = 0
  function step(input = {}) {
    player.step(1 / hz, {
      direction: north,
      future: tech,
      run: true,
      jump: false,
      dive: false,
      dash: false,
      ...input,
    })
    const { x, y, z } = player.position
    assert.ok(Math.abs(x) < extent && Math.abs(z) < extent && y >= 0)
    assert.ok(player.flowWeight >= 0 && player.flowWeight <= 1)
    peak = Math.max(peak, y)
  }
  return { player, step, tricks, peak: () => peak }
}

for (const tech of [false, true]) {
  const name = tech ? 'courier' : 'swordsman'
  const bytes = await readFile(new URL('../public/actors/' + name + '.glb', import.meta.url))
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const actor = (tech ? bindCourier : bindSwordsman)(model)
  const weapon = equip(actor.root, actor.joints, tech)
  for (const hz of [30, 60, 120, 144]) {
    // Climbing requires contact with a real side and works even at walking pace.
    for (const delay of [0.16, 0.28, 0.43]) {
      const { player, step, tricks } = trial(23, tech, hz)
      const gap = Math.round(delay * hz)
      for (let n = 0; n < 2 * hz; n++) {
        step({ run: false, jump: n === 0 || n === gap || n === 2 * gap })
        if (player.grounded) break
      }
      assert.ok(tricks.includes(flowMoves.wall[+tech]))
      assert.equal(player.surface, ascent[2])
    }
    const water = trial(2, tech, hz)
    const flip = trial(0, tech, hz)
    const wall = trial(23, tech, hz)
    const take = (s) => Math.round(s * hz)
    const seen = new Set()
    for (let i = 0; i < take(1.4); i++) {
      water.step({ jump: i === take(0.42) })
      flip.step({ jump: i === 0 || i === take(0.43), dash: i === take(0.25) })
      wall.step({ jump: i === 0 || i === take(0.25) || i === take(0.5) })
      if (hz !== 60) continue
      for (const { player } of [water, flip, wall]) {
        if (!player.flowWeight) continue
        seen.add(player.flow)
        for (const reduced of [false, true]) {
          const render = () => {
            actor.update(i / hz, player.gait, 1, DEFAULT_LAB, () => {
              weapon({ ready: 1, dash: player.dash, hurt: -1, strike: -1, combo: 0 }, reduced, player.gait.moving)
              cityPose(actor.joints, player, tech, reduced)
            })
            actor.root.updateMatrixWorld(true)
          }
          render()
          const before = actor.joints.map((j) => j.matrixWorld.clone())
          if (player.flipTurn > 0.47 && player.flipTurn < 0.53) {
            const upsideDown = before[2].elements[13] < before[0].elements[13]
            assert.equal(upsideDown, !reduced, 'Only the full-motion roll should invert the actor')
          }
          render()
          before.forEach((m, id) =>
            assert.ok(m.elements.every(Number.isFinite) && m.equals(actor.joints[id].matrixWorld)),
          )
        }
      }
    }
    if (hz === 60) assert.deepEqual([...seen].sort(), Object.keys(flowMoves).sort())
    assert.ok(water.tricks.includes(flowMoves.water[+tech]) && water.peak() > 1.55)
    assert.ok(flip.tricks.includes(flowMoves.flip[+tech]) && flip.peak() > 2.6)
    assert.equal(flip.player.surface?.kind, 'bridge')
  }
  // Cycling heroes refreshes a dash once, never the maneuver itself. A queued
  // dive must release the acrobatic pose and still hit the ground.
  const air = trial(0, tech)
  for (let i = 0; i < 88; i++)
    air.step({
      direction: idle,
      jump: i === 0 || i === 24 || i === 49 || i === 80,
      dash: i === 35 || i === 67,
      future: i < 62 ? tech : !tech,
    })
  assert.deepEqual(air.tricks, [flowMoves.flip[+tech]])
  air.step({ dive: true, future: !tech })
  assert.equal(air.player.flow, '')
  assert.ok(air.player.diving)
  for (let i = 0; i < 120; i++) air.step({ direction: idle, future: !tech })
  assert.ok(air.player.grounded)
  const away = trial(23, tech)
  for (let i = 0; i < 70; i++)
    away.step({ jump: i === 0 || i === 30 || i === 60, direction: i < 59 ? north : idle })
  assert.ok(!away.tricks.includes(flowMoves.wall[+tech]), 'Must press toward wall')
  // A dry sprint next to the canal cannot launch from water.
  const bridge = trial(0, tech)
  for (let i = 0; i < 160; i++) bridge.step({ jump: i === 146 })
  assert.ok(!bridge.tricks.includes(flowMoves.water[+tech]))
  console.log(
    name + ': facade vault, aerial roll, canal leap, pose stability, reduced motion and dive cancel passed',
  )
}
