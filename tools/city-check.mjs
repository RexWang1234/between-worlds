import assert from 'node:assert/strict'
import { CityGame, neutral } from '../src/city-game.ts'
import { ascent, tower } from '../src/city-map.ts'

const g = new CityGame()
const p = g.player
const dt = 1 / 120
const tick = (controls) => g.step(dt, { ...neutral(), ...controls })
const go = (steps, controls) => {
  for (let i = 0; i < steps; i++) tick(controls)
}
for (const lens of ['A', 'B', 'C']) {
  g.lens = lens
  g.tech = g.night = false
  g.travel(4)
  const forward = { run: true, z: lens === 'C' ? -1 : 1 }
  for (let i = 0; i < 410 && !g.protectedTunnel; i++) tick(forward)
  assert.equal(g.night, true)
  assert.equal(g.tech, false)
  assert.equal(g.protectedTunnel, true)
  go(280, { z: -1, run: true })
  assert.ok(p.position.z < 30 && !g.protectedTunnel)
  tick({ swap: true })
  assert.ok(g.tech && !g.night)
  g.travel(5)
  go(74, lens === 'C' ? { z: -1 } : { x: -1 })
  assert.equal(p.ability, '磁轨滑行')
  g.travel(2)
  go(53, { z: -1, run: true })
  assert.equal(p.ability, '喷射掠水')
  tick({ z: -1, run: true, swap: true })
  assert.equal(p.ability, '水上漂')
  g.travel(1)
  const edges = [9.8, 5.6, 2.05, -6.95, -16.1]
  let next = 0,
    takeoff = 0
  for (let i = 0; i < 840 && !g.peak; i++) {
    const jump = p.grounded && p.position.z <= edges[next]
    if (jump) {
      next++
      takeoff = i
    }
    const again = next !== 2 && i - takeoff === 36
    tick({ jump: jump || again, swap: again, run: true, z: -1 })
  }
  assert.equal(p.surface, tower)
  assert.deepEqual(
    [...g.places],
    ascent.map((s) => s.id),
  )
  assert.ok(g.peak)
  g.peak = false
}
g.tech = g.night = false
g.travel(3)
go(500)
assert.equal(g.fight.hp, 100)
const events = []
g.cue = (name, at) => events.push([name, at.clone()])
go(140, { run: true, z: -1 })
assert.ok(g.inRing)
go(490, { attack: true })
assert.ok(events.some(([k]) => k === 'hit'))
assert.ok(g.fight.kills > 0 || g.round > 0)
assert.ok(events.filter(([k]) => k === 'hit').every(([, v]) => v.length() < 8))
g.travel(0)
assert.equal(g.fight.hp, 100)
assert.equal(g.places.size, 0)
const at = p.position.clone()
for (const lens of ['B', 'C', 'A']) {
  g.lens = lens
  tick({})
}
assert.equal(at.distanceTo(p.position), 0)
console.log('City · A/B/C ascent, water, rails, tunnel, swap, safe streets, hit feedback and reset passed.')

// Every illustrated technique can be reached from its practice point.
g.lens = 'C'
g.tricks.clear()
for (const tech of [false, true]) {
  g.tech = g.night = tech
  g.travel(2)
  go(53, { z: -1, run: true })
  g.travel(0)
  tick({ z: -1, jump: true, skill: true })
  go(70, { z: -1, skill: true })
  g.travel(5)
  go(50, { z: -1 })
  g.travel(6)
  go(39, { z: -1, run: true })
  tick({ z: -1, jump: true, run: true })
  go(45, { z: -1, run: true })
  g.travel(7)
  go(86, { z: -1 })
}
g.travel(0)
tick({ jump: true })
tick({ swap: true })
assert.equal(g.tricks.size, 13, JSON.stringify([...g.tricks]))
console.log('Guide · 12 distinct techniques and aerial switch reachable.')
