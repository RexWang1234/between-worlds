import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bindCourier, bindSwordsman } from '../src/courier.ts'
import { DEFAULT_LAB } from '../src/locomotion.ts'
import { equip } from '../src/weapons.ts'
import { airPose, Runner } from '../src/run-motion.ts'
import { course } from '../src/run-course.ts'

const east = new Vector3(1, 0, 0),
  idle = new Vector3()
function trial(blocks = [], x = 1.3, z = 0, hz = 120) {
  const runner = new Runner(blocks)
  runner.reset(x, z, false)
  const events = []
  const ledges = []
  const p = runner.position
  let peak = 0
  runner.onEvent = (kind, b) => {
    events.push(kind)
    if (kind === 'land' || kind === 'slam') {
      assert.ok(runner.grounded && runner.surface === b)
      assert.equal(p.y, b?.h ?? 0)
    }
    if (kind === 'land' || kind === 'spring' || kind === 'slam') ledges.push(b?.id ?? -1)
  }
  function step(input = {}) {
    runner.step(1 / hz, {
      direction: idle,
      run: true,
      jump: false,
      dash: false,
      dive: false,
      future: false,
      ...input,
    })
    assert.ok(Number.isFinite(p.x + p.y + p.z + runner.gait.angle))
    assert.ok(p.y >= 0 && p.x >= 0 && p.x <= 54 && Math.abs(p.z) <= 4)
    assert.ok(runner.shadowHeight <= p.y + 1e-5)
    peak = Math.max(peak, p.y)
  }
  function run(frames, input) {
    for (let i = 0; i < frames; i++) step(input)
  }
  return { runner, p, events, ledges, step, run, peak: () => peak }
}

// With a held sprint the same sequence reaches every roof, the spring and
// the run-out. The first contact also works from rest at the sky spawn.
for (const hz of [30, 60, 120, 144]) {
  const sim = trial(course(), 3.04, -1.55, hz)
  const presses = [3.04, 5.5, 8.65, 13.1, 17.8, 30, 36, 43, 47.75]
  for (let frame = 0; frame < 11 * hz; frame++) {
    const jump = sim.p.x >= presses[0]
    if (jump) presses.shift()
    sim.step({ direction: east, jump })
  }
  assert.deepEqual(sim.ledges, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, -1])
  assert.equal(sim.p.x, 54)
  const free = trial([], 5, 0, hz)
  free.step({ jump: true })
  free.run(Math.round(0.3 * hz) - 1)
  assert.ok(Math.abs(free.peak() - 1.3) < 0.015)
  free.step({ jump: true })
  free.run(Math.round(hz * 0.1))
  free.step({ jump: true })
  free.run(hz)
  assert.deepEqual(free.events, ['jump', 'double', 'land'])
  assert.ok(free.peak() > 2.66 && free.peak() < 2.701)
  free.step({ dash: true })
  free.run(Math.ceil(0.25 * hz))
  assert.ok(Math.abs(free.p.x - 7) < 0.001)
  free.step({ dash: true })
  free.run(Math.ceil(0.15 * hz))
  assert.equal(free.events.filter((e) => e === 'dash').length, 1)
  console.log(hz + ' Hz: traversed 12 consecutive landings, peaked at ' + free.peak().toFixed(2) + ' m, 2 m dash')
}

const relay = trial()
relay.step({ jump: true, dash: true })
relay.run(29)
const before = relay.runner.vy
relay.step({ future: true })
assert.ok(Math.abs(before - relay.runner.vy) < 0.3, 'Air relay should preserve momentum')
assert.equal(relay.runner.cooldown, 0)
relay.step({ future: true, dash: true })
relay.step({ future: false })
assert.ok(relay.runner.cooldown > 0.65, 'Only one air refresh per flight')
relay.step({ dive: true })
relay.run(60)
assert.deepEqual(relay.events, ['dash', 'jump', 'airSwap', 'dash', 'dive', 'slam'])

const buffered = trial()
buffered.step({ jump: true })
buffered.run(67)
buffered.step({ jump: true })
buffered.run(15)
assert.deepEqual(buffered.events, ['jump', 'land', 'jump'])
assert.ok(!buffered.runner.grounded)

const rail = { kind: 'rail', id: 5, broken: false, x: 6, z: 0, w: 3, d: 1, h: 1, realm: 0 }
const miss = trial([rail], 6, 0)
miss.step({ jump: true })
miss.run(70)
assert.equal(miss.runner.surface, rail)
miss.step({ future: true })
assert.equal(miss.runner.shadowHeight, 0)
assert.ok(!miss.runner.grounded)
miss.run(5, { future: true })
miss.step({ future: true, jump: true })
assert.equal(miss.events.at(-1), 'jump', 'Coyote window')
miss.run(28, { future: true })
miss.step({ future: true, jump: true })
assert.equal(miss.events.at(-1), 'double')

const box = { kind: 'crate', id: 2, broken: false, x: 5, z: 0, w: 2, d: 2, h: 0.65, realm: -1 }
const walls = trial([box], 2.4, 0)
walls.step({ dash: true })
walls.run(50, { direction: east })
assert.ok(walls.p.x <= 3.77 && walls.p.x >= 3.74)
walls.step({ direction: east, jump: true })
walls.run(39, { direction: east })
walls.run(60)
assert.equal(walls.runner.surface, box)
box.broken = true
walls.run(28)
assert.equal(walls.p.y, 0, 'Fall when footing breaks')
const bounce = trial([{ kind: 'spring', id: 8, x: 2, z: 0, w: 2, d: 2, h: 0.2, broken: false, realm: -1 }], 2, 0)
bounce.run(300)
assert.deepEqual(bounce.events, ['spring', 'land'])
assert.ok(bounce.peak() > 3)
console.log('Relay, dive, buffered jump, coyote window, switching, broken support and spring rearming OK')

// Exercise the shipped skins with the same overlay ordering as the renderer.
// On impact the bent knees must absorb weight without moving planted soles.
for (const future of [false, true]) {
  const name = future ? 'courier' : 'swordsman'
  const bytes = await readFile(new URL('../public/actors/' + name + '.glb', import.meta.url))
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const { root, joints, update } = (future ? bindCourier : bindSwordsman)(model)
  const weapon = equip(root, joints, future)
  const sim = trial()
  const actor = sim.runner
  const at = (i) => joints[i].getWorldPosition(new Vector3())
  let maxDrop = 0,
    previousFeet
  for (let i = 0; i < 160; i++) {
    sim.step({ jump: i === 0 || i === 37, dive: i === 83, direction: east, future })
    const action = { ready: 1, dash: -1, hurt: -1, strike: actor.diving ? 0.19 : -1, combo: 2 }
    const tick = () => update(i / 120, actor.gait, 1, DEFAULT_LAB, () => weapon(action, false, actor.gait.moving))
    tick()
    const before = [at(5), at(11)]
    const hip = at(0)
    const render = () =>
      update(i / 120, actor.gait, 1, DEFAULT_LAB, () => {
        weapon(action, false, actor.gait.moving)
        airPose(joints, actor, future)
      })
    render()
    root.updateMatrixWorld(true)
    const feet = [at(5), at(11)]
    if (previousFeet && !actor.grounded) {
      for (let f = 0; f < 2; f++)
        assert.ok(feet[f].distanceTo(previousFeet[f]) < 0.175, 'Foot snapped at frame ' + i)
    }
    previousFeet = feet
    if (actor.grounded) {
      maxDrop = Math.max(maxDrop, hip.y - at(0).y)
      for (const [idx, foot] of [5, 11].entries())
        assert.ok(before[idx].distanceTo(at(foot)) < 0.002, 'Sole drift on impact')
    }
    if (i === 30) assert.ok(Math.abs(at(4).z - at(10).z) > 0.45, 'Need clear lead knee')
    for (const joint of joints) assert.ok(joint.matrixWorld.elements.every(Number.isFinite))
    if (i % 17 === 0) {
      const poses = joints.map((j) => j.matrixWorld.clone())
      render()
      root.updateMatrixWorld(true)
      poses.forEach((m, j) => assert.ok(m.equals(joints[j].matrixWorld), 'Accumulated pose on pause'))
    }
  }
  assert.ok(maxDrop > 0.14)
  console.log(name + ' air pose: lead knee, pause, dive, planted landing OK')
}
