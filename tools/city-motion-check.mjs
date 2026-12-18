import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bindCourier, bindSwordsman } from '../src/courier.ts'
import { DEFAULT_LAB } from '../src/locomotion.ts'
import { equip } from '../src/weapons.ts'
import { sites, ascent, points, top, extent } from '../src/city-map.ts'
import { CityRunner, cityPose } from '../src/city-motion.ts'

const north = new Vector3(0, 0, -1),
  south = north.clone().negate(),
  idle = new Vector3(),
  east = new Vector3(1, 0, 0)
function trial(spawn, tech = false, hz = 120) {
  const runner = new CityRunner(sites)
  runner.reset(spawn.x, spawn.z, tech)
  const heading = spawn.heading ?? 0
  const forward = new Vector3(-Math.sin(heading), 0, -Math.cos(heading))
  runner.gait.reset(Math.atan2(forward.x, forward.z))
  const p = runner.position
  const events = [],
    tricks = [],
    landings = []
  let peak = 0
  runner.onEvent = (name, site) => {
    events.push(name)
    if (name === 'land' || name === 'slam') {
      assert.equal(runner.surface, site)
      assert.equal(p.y, site ? top(site, p.x, p.z) : 0)
      landings.push(site)
    }
  }
  runner.onTrick = (name) => tricks.push(name)
  function step(input = {}) {
    runner.step(1 / hz, {
      run: true,
      direction: forward,
      jump: false,
      dive: false,
      dash: false,
      future: tech,
      ...input,
    })
    assert.ok(Number.isFinite(p.x + p.y + p.z + runner.vy + runner.gait.angle))
    assert.ok(p.y >= 0 && Math.abs(p.z) <= extent && Math.abs(p.x) <= extent)
    if (p.z > 30 && p.z < 44) assert.ok(Math.abs(p.x) <= 2.6 || Math.abs(p.x) >= 3.96)
    assert.ok(runner.shadowHeight <= p.y + 1e-5)
    peak = Math.max(peak, p.y)
  }
  function run(frames, input) {
    for (let i = 0; i < frames; i++) step(input)
  }
  return { p, runner, events, tricks, landings, step, run, peak: () => peak }
}

// Start from the real east spawn. No teleporting, skill hold or dashes.
// Sprint, jump twice, single jump to the awning, then double at each eave.
for (const hz of [30, 60, 120, 144]) {
  for (const tech of [false, true]) {
    for (const delay of [0.2, 0.3, 0.35]) {
      const sim = trial(points[1], tech, hz)
      const edges = [points[1].z, 5.6, 2.05, -6.95, -16.1]
      let takeoff = 0,
        next = 0,
        future = tech
      for (let i = 0; i < 7 * hz && sim.landings.length < ascent.length; i++) {
        const jump = sim.runner.grounded && sim.p.z <= edges[next]
        if (jump) {
          next++
          takeoff = i
        }
        const again = next !== 2 && i - takeoff === Math.round(delay * hz)
        if (again && delay === 0.3) future = !future
        sim.step({ jump: jump || again, future })
      }
      assert.deepEqual(
        sim.landings.map((s) => s?.id),
        ascent.map((s) => s.id),
      )
      assert.equal(sim.events.filter((e) => e === 'airSwap').length, delay === 0.3 ? 4 : 0)
      if (delay !== 0.3) {
        assert.ok(sim.tricks.includes(tech ? '轴旋跃迁' : '凌空回身'))
        assert.ok(sim.tricks.includes(tech ? '斜面增压' : '借檐'))
      }
    }
  }
  console.log(hz + ' Hz: both heroes cleared all five east roofs, including mid-air relays')
}

const flights = []
for (const tech of [false, true]) {
  const skim = trial(points[2], tech)
  skim.run(60)
  assert.ok(skim.runner.skimming)
  assert.deepEqual(skim.tricks, [tech ? '喷射掠水' : '水上漂'])
  assert.ok(skim.runner.gait.speed > (tech ? 7.8 : 6.5))
  skim.run(30, { run: false })
  assert.equal(skim.runner.ability, '')
  const rail = trial(points[5], tech)
  assert.equal(rail.runner.surface.kind, 'rail')
  rail.run(60)
  assert.ok(rail.runner.grinding && rail.p.x < -13)
  assert.deepEqual(rail.tricks, [tech ? '磁轨滑行' : '踏索'])
  rail.step({ jump: true })
  rail.run(20)
  assert.ok(rail.runner.spin > 0 && rail.p.y > 2)
  const ontoRail = trial({ ...points[5], x: -7.65, z: -12.7 }, tech)
  ontoRail.step({ jump: true })
  ontoRail.run(74)
  assert.equal(ontoRail.landings[0]?.kind, 'rail')
  assert.ok(ontoRail.runner.grinding && Math.abs(ontoRail.p.z - points[5].z) < 0.03)
  const glide = trial(points[1], tech)
  glide.step({ jump: true, direction: idle })
  for (let i = 0; i < 240 && !glide.runner.grounded; i++) glide.step({ direction: idle, skill: true })
  assert.ok(glide.runner.grounded)
  assert.deepEqual(glide.tricks, [tech ? '矢量推进' : '云中飘'])
  assert.ok(Math.abs(glide.peak() - 1.3) < 0.003)
  const air = trial(points[4], tech)
  let frames = 0
  air.step({ jump: true })
  for (let i = 0; i < 240 && !air.runner.grounded; i++) {
    air.step({ skill: true })
    if (air.runner.gliding) frames++
  }
  flights.push(frames)
  const swap = trial(points[4], tech)
  swap.step({ jump: true, dash: true })
  swap.run(30)
  const before = swap.runner.vy
  swap.step({ future: !tech })
  assert.ok(Math.abs(swap.runner.vy - before) < 0.3)
  assert.equal(swap.runner.cooldown, 0)
  swap.step({ future: !tech, dash: true })
  swap.step()
  assert.ok(swap.runner.cooldown > 0.65)
  swap.step({ dive: true })
  swap.run(60)
  assert.deepEqual(swap.events, ['dash', 'jump', 'airSwap', 'dash', 'dive', 'slam'])
}
assert.ok(flights[0] > flights[1] && flights[1] > 48, 'Wuxia hangs in the air longer than the courier')
console.log('Skims, rail, air skill, single air refresh, dive: OK')

// Catch a dive grazing the side of a solid roof. The overlap used to
// decide landing must agree with the solid boundary, even on a slope.
const eave = ascent[2]
const grazing = trial({ x: eave.x + eave.w / 2 + 0.18, z: eave.z })
grazing.step({ jump: true, direction: idle })
grazing.run(35, { direction: idle })
grazing.step({ dive: true, direction: idle })
grazing.run(30, { direction: idle })
assert.equal(grazing.runner.surface, eave)
assert.ok(grazing.p.y > eave.h)

const tunnel = trial(points[4])
tunnel.run(220)
assert.ok(tunnel.p.z > 35)
const heading = tunnel.runner.gait.angle,
  prev = tunnel.p.z
tunnel.runner.turnAround()
assert.equal(tunnel.runner.gait.angle, heading + Math.PI)
tunnel.step({ direction: north })
assert.ok(tunnel.p.z < prev - 0.04)
tunnel.run(110, { direction: east })
assert.equal(tunnel.p.x, 2.6)
const bridge = trial(points[0])
bridge.run(260)
assert.equal(bridge.events.length, 0)
assert.ok(Math.abs(bridge.peak() - 1.15) < 0.001)
assert.ok(!bridge.tricks.length)
const spring = trial(sites.find((s) => s.kind === 'spring'))
spring.run(250, { direction: idle })
assert.deepEqual(spring.events, ['spring', 'land'])
assert.ok(spring.peak() > 3)
const wall = trial({ x: 9, z: 0 })
wall.step({ dash: true })
wall.run(80)
assert.ok(wall.p.z >= -1.061 && wall.p.z < -1.05)
const dash = trial(points[4])
dash.step({ dash: true, direction: south })
dash.run(40, { direction: idle })
assert.ok(Math.abs(dash.p.z - points[4].z - 2) < 0.001)
console.log('Tunnel, bridge, spring, solid eave and 2 m dash: OK')

// Render each new pose against the shipped skeleton. Pausing must not
// integrate the overlay again or accumulate joint transforms.
for (const tech of [false, true]) {
  const name = tech ? 'courier' : 'swordsman'
  const bytes = await readFile(new URL('../public/actors/' + name + '.glb', import.meta.url))
  const model = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const { root, joints, update } = (tech ? bindCourier : bindSwordsman)(model)
  const weapon = equip(root, joints, tech)
  for (const point of [2, 5]) {
    const sim = trial(points[point], tech)
    const runner = sim.runner
    for (let i = 0; i < 155; i++) {
      sim.step({ jump: i === 56, skill: i > 75 })
      const render = () => {
        update(i / 120, runner.gait, 1, DEFAULT_LAB, () => {
          weapon({ ready: 1, dash: -1, hurt: -1, strike: -1, combo: 0 }, false, runner.gait.moving)
          cityPose(joints, runner, tech)
        })
        root.updateMatrixWorld(true)
      }
      render()
      for (const j of joints) assert.ok(j.matrixWorld.elements.every(Number.isFinite))
      if (point === 5 && i === 48) {
        for (const foot of [5, 11]) {
          const sole = joints[foot].getWorldPosition(new Vector3())
          assert.ok(Math.abs(sole.y - 0.102) < 0.01 && Math.abs(sole.x) < 0.07, 'Both feet land on the rail')
        }
      }
      if (i % 17 === 0) {
        const baked = joints.map((j) => j.matrixWorld.clone())
        render()
        baked.forEach((m, k) => assert.ok(m.equals(joints[k].matrixWorld), 'Motion must not drift on pause'))
      }
    }
  }
  console.log(name + ': water, rail, aerial and spin poses stable on pause')
}
