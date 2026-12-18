import assert from 'node:assert/strict'
import { Box3, Scene } from 'three/webgpu'
import { CityGame, courts, neutral } from '../src/city-game.ts'
import { sentinel } from '../src/sentinel.ts'

const dt = 1 / 120
const tick = (g, keys = {}) => g.step(dt, { ...neutral(), ...keys })
function until(g, ready) {
  for (let i = 0; i < 360; i++) {
    if (ready()) return
    tick(g)
  }
  assert.fail('Timed out waiting for ' + ready)
}
const near = (actual, want, eps = 1e-6) => assert.ok(Math.abs(actual - want) <= eps, actual + ' vs ' + want)

// Isolate deployment from combat. Retire each wave and let the actual
// street timers and clear counters install the next formation.
{
  const g = new CityGame()
  g.travel(21)
  const alive = (c) => g.fight.foes.filter((f) => f.court === c && f.visible)
  const retire = (c) => {
    for (const f of alive(c)) {
      f.hp = 0
      f.visible = false
    }
  }
  for (const c of courts.slice(1)) {
    assert.equal(alive(c).filter((f) => f.assassin).length, 0)
    retire(c)
    until(g, () => alive(c).length > 0)
    const assassins = alive(c).filter((f) => f.assassin)
    assert.equal(assassins.length, 1)
    assert.equal(assassins[0].maxHp, 76)
    assert.equal(assassins[0].wave, 2)
    retire(c)
    tick(g)
  }
  const escort = alive(courts[0])
  assert.deepEqual(
    escort.map((f) => [f.kind, f.assassin]),
    [
      ['boss', false],
      ['moth', true],
      ['moth', false],
    ],
  )
  assert.ok(escort[1].position.x < escort[0].position.x)
}

function duel(future = false) {
  const g = new CityGame()
  g.tech = g.night = future
  g.travel(21)
  const c = courts[2]
  g.player.reset(c.x, c.z + 3, future)
  g.fight.place(6, c, 'moth', 0, 0, 2, true)
  g.fight.place(7, c, undefined, 0, 0, 2, true)
  const f = g.fight.foes[6]
  f.assassin = true
  f.hp = f.maxHp = 76
  return { g, f }
}

for (const evade of [false, true]) {
  const { g, f } = duel()
  const origin = f.position.clone()
  tick(g)
  assert.equal(f.phase, 'windup')
  assert.equal(f.range, 3.9)
  assert.equal(f.halfAngle, 0.22)
  const start = f.time
  until(g, () => f.progress > 0.5)
  // Moving sideways after lock should avoid both damage and tracking.
  if (evade) g.player.reset(origin.x + 1.2, origin.z + 3, false)
  until(g, () => f.phase === 'attack')
  near(f.time - start, 0.72, dt + 1e-6)
  near(f.angle, 0)
  assert.ok(f.position.equals(origin))
  until(g, () => {
    if (f.progress >= 0.28) return true
    assert.equal(g.fight.hp, 100)
    assert.ok(f.position.equals(origin))
    return false
  })
  assert.equal(g.fight.hp, evade ? 100 : 85)
  until(g, () => f.phase === 'recover')
  near(f.position.x, origin.x)
  near(f.position.z - origin.z, 2.25)
  assert.equal(f.lunge, 0)
  assert.ok(!g.fight.counterReady)
  const rest = f.time
  until(g, () => f.phase === 'chase')
  near(f.time - rest, 0.87, dt + 1e-6)
  assert.equal(g.fight.hp, evade ? 100 : 85)
}

for (const future of [false, true]) {
  const { g, f } = duel(future)
  until(g, () => f.phase === 'attack')
  tick(g, { dash: true, z: -1 })
  until(g, () => g.fight.counterReady)
  assert.equal(g.fight.hp, 100)
  until(g, () => f.phase === 'recover')
  // Allow the dash strike window to expire. The counter lasts longer.
  for (let i = 0; i < 37; i++) tick(g)
  tick(g, { press: true })
  until(g, () => f.hp < 76)
  assert.equal(g.street.special, '闪身反击')
  assert.ok(!g.fight.counterReady)
  assert.equal(g.fight.hp, 100)
}

{
  const g = new CityGame()
  g.street.practice = true
  g.travel(3)
  g.player.reset(0, 2, false)
  const f = g.fight.foes[0]
  f.hp = f.maxHp / 2
  // Measure the simulation clock. A hit-stop holds both the warning
  // and the enemy pose, without adding time to the recovery.
  for (const [range, arc, cast] of [
    [3.95, Math.PI, 1.13],
    [3.27, Math.PI, 0.91],
    [4.35, 0.36, 0.65],
    [3.27, Math.PI, 0.91],
  ]) {
    until(g, () => f.phase === 'windup')
    assert.ok(f.enraged)
    assert.equal(f.surging, range === 3.95)
    assert.equal(f.range, range)
    assert.equal(f.halfAngle, arc)
    const start = f.time,
      origin = f.position.clone(),
      hp = g.fight.hp
    until(g, () => f.phase === 'attack')
    near(f.time - start, cast, dt + 1e-6)
    assert.ok(f.position.equals(origin))
    until(g, () => f.phase === 'recover')
    near(f.position.distanceTo(origin), arc === Math.PI ? 0 : 1.5)
    assert.equal(g.fight.hp, hp - 19)
    const rest = f.time
    until(g, () => f.phase === 'chase')
    near(f.time - rest, 0.58, dt + 1e-6)
  }
  g.travel(3)
  assert.ok(!f.enraged && !f.surging && !f.lunge)
  assert.equal(f.hp, 310)
}

// Smoke-test the actual render path with one pooled slot changing roles.
// No DOM or GPU is required. A repeated contact frame must stay still.
{
  const { f } = duel()
  const scene = new Scene()
  const draw = sentinel(scene)
  const bounds = new Box3()
  for (const kind of ['moth', 'assassin', 'boss', 'beetle', 'wisp']) {
    f.kind = kind === 'assassin' ? 'moth' : kind
    f.assassin = kind === 'assassin'
    f.enraged = kind === 'boss'
    f.halfAngle = f.assassin ? 0.22 : 0.36
    for (const future of [false, true]) {
      for (const reduced of [true, false]) {
        for (const phase of ['idle', 'windup', 'attack', 'hit']) {
          f.time += 0.3
          f.phase = phase
          f.progress = 0.5
          const frame = () => {
            draw(f, future, reduced)
            scene.updateMatrixWorld()
            bounds.makeEmpty()
            scene.traverseVisible((m) => {
              if (!m.isMesh) return
              assert.ok(m.matrixWorld.elements.every(Number.isFinite))
              if (m.castShadow) bounds.union(new Box3().setFromObject(m, true))
            })
            assert.ok(!bounds.isEmpty())
            return bounds.clone()
          }
          assert.ok(frame().equals(frame()), 'same snapshot changes pose')
        }
      }
    }
  }
}
console.log(
  'Street rush • formations, locked lunges, dodge counters, phase-two timing and dual-realm poses passed',
)
