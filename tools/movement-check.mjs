// Run with node --experimental-strip-types tools/movement-check.mjs
import assert from 'node:assert/strict'
import { Vector3 } from 'three/webgpu'
import { DEFAULT_LAB, Locomotion } from '../src/locomotion.ts'

const forward = new Vector3(0, 0, 1)
const right = new Vector3(1, 0, 0)
const rest = new Vector3()

function simulate(fps) {
  const gait = new Locomotion()
  gait.reset(0)
  const position = new Vector3()
  let wall = Infinity
  // Match the bridge's slide contract, with a single wall perpendicular to X.
  function slide(delta) {
    delta.x = Math.min(delta.x, wall - position.x)
    position.add(delta)
    return delta
  }
  function tick(direction, pace) {
    gait.advance(position, direction, pace, 1 / fps, DEFAULT_LAB, slide)
  }

  function ramp(direction, pace, target) {
    const initial = gait.speed
    for (let i = 0; i < fps; i++) {
      const before = gait.speed
      tick(direction, pace)
      const change = (gait.speed - before) * Math.sign(target - initial)
      assert.ok(change >= -1e-6 && change <= 30 / fps, `${fps} Hz: abrupt or reversed ${pace} ramp`)
      if (i === 0) assert.ok(change > 0 && change < Math.abs(target - initial), 'Expected gradual response')
    }
    assert.ok(Math.abs(gait.speed - target) < 1e-6, `Expected ${target} m/s, got ${gait.speed}`)
  }

  ramp(forward, 'walk', 2.65)
  ramp(forward, 'run', 4.8)
  ramp(forward, 'slow', 1.3)
  ramp(rest, 'slow', 0)
  assert.ok(gait.feet.every((foot) => foot.contact))
  ramp(forward, 'run', 4.8)

  // Measure the first frame facing within 5 degrees of a 90 degree turn.
  let turnTime = Infinity
  for (let i = 1; i <= fps; i++) {
    tick(right, 'run')
    if (Math.abs(gait.angle - Math.PI / 2) < Math.PI / 36) turnTime = Math.min(turnTime, i / fps)
  }
  assert.ok(turnTime > 1 / fps && turnTime <= 0.3, `Unexpected turn time ${turnTime}s`)
  ramp(rest, 'run', 0)
  ramp(right, 'run', 4.8)
  wall = position.x + 0.4
  for (let i = 0; i < fps; i++) tick(right, 'run')
  assert.equal(position.x, wall)
  assert.equal(gait.speed, 0)
  assert.ok(gait.feet.every((foot) => foot.contact))
  const phase = gait.phase
  for (let i = 0; i < fps; i++) {
    tick(right, 'run')
    assert.equal(gait.phase, phase, 'Blocked motion must not advance the stride')
    assert.equal(gait.struck, false, 'Blocked motion must not trigger footsteps')
  }
  console.log(`${fps} Hz: ${position.z.toFixed(3)} m forward, turn within 5° in ${Math.round(turnTime * 1000)} ms`)
  return { distance: position.z, turnTime }
}

const samples = [30, 60, 120].map(simulate)
for (const key of ['distance', 'turnTime']) {
  const values = samples.map((sample) => sample[key])
  assert.ok(Math.max(...values) - Math.min(...values) <= 0.05, `Frame-rate-dependent ${key}`)
}
