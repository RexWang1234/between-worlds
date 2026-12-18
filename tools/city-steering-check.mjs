import assert from 'node:assert/strict'
import { CityGame, neutral, courts } from '../src/city-game.ts'
import { CityPistol } from '../src/city-pistol.ts'
import { Vector3 } from 'three/webgpu'
const step = (g, keys = {}) => g.step(1 / 120, { ...neutral(), ...keys })
const advance = (g, n, keys) => {
  for (let i = 0; i < n; i++) step(g, keys)
}
const error = (a, b) => Math.acos(Math.min(1, Math.max(-1, Math.cos(a - b))))
const create = (tech = false, id = 0) => {
  const g = new CityGame()
  g.tech = g.night = tech
  g.travel(id)
  return g
}
for (const lens of ['A', 'B', 'C']) {
  const g = create()
  g.lens = lens
  if (lens === 'C') g.viewAngle = -0.84
  // Switch direction inside all three attacks, across the +/-pi seam as well.
  for (const [x, z] of [
    [0, -1],
    [1, 0],
    [-1, 0],
    [0, 1],
    [-1, -1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [0, 1],
  ]) {
    const input = { x, z, attack: true, run: true }
    step(g, input)
    const target = Math.atan2(x, z) + g.directionYaw
    assert.ok(error(g.fight.facing, target) < 1e-6, 'manual heading has priority')
    advance(g, 13, input)
    assert.ok(error(g.player.gait.angle, Math.atan2(x, z) + g.directionYaw) < 0.16, lens + ' attack turn')
  }
}
// Last instant reversal at the contact frame. The sword must land on the new
// side once, even if there's a closer enemy on the original side.
const room = (tech = false) => {
  const g = create(tech, 21)
  g.player.reset(39, 0, tech)
  for (const [i, x] of [
    [6, -1.05],
    [7, 1.24],
  ])
    g.fight.place(i, courts[2], 'beetle', x, 0, 1, true)
  return g
}
{
  const g = room()
  const [left, right] = g.fight.foes.slice(6)
  advance(g, 16, { x: -1, attack: true })
  assert.equal(g.street.combo, 0)
  for (let i = 0; i < 12 && !g.street.combo; i++) step(g, { x: 1, attack: true })
  assert.equal(g.fight.pose.strike, 0.4)
  assert.ok(error(g.player.gait.angle, Math.PI / 2) < 0.4)
  assert.equal(left.hp, left.maxHp)
  assert.equal(right.hp, right.maxHp - 20)
  assert.ok(g.fight.freeze > 0)
  step(g, { x: -1, attack: true })
  assert.equal(g.fight.freeze, 0)
  assert.equal(g.fight.facing, -Math.PI / 2)
  advance(g, 10, { x: -1 })
  assert.equal(g.street.combo, 1)
}
{
  const g = room(true)
  step(g, { press: true, x: 1 })
  advance(g, 10, { x: 1 })
  assert.equal(g.street.pistol.serial, 1)
  assert.equal(g.fight.foes[6].hp, g.fight.foes[6].maxHp)
  assert.equal(g.fight.foes[7].damage, 19)
  const impact = g.street.pistol.end.clone()
  advance(g, 10, { x: -1 })
  assert.ok(g.street.pistol.end.equals(impact), 'issued shots must remain in world space')
  advance(g, 20, { x: -1, attack: true })
  assert.equal(g.street.pistol.serial, 2)
  assert.equal(g.fight.foes[6].damage, 19)
}
{
  const g = create(true, 21)
  advance(g, 45, { z: -1 })
  step(g, { press: true })
  advance(g, 40)
  assert.equal(g.street.pistol.serial, 1)
  assert.equal(g.street.combo, 1, 'auto aim with no direction hits at range')
  assert.equal(g.street.pistol.aim > 0, true)
  step(g, { swap: true })
  assert.equal(g.street.pistol.aim, 0)
  assert.equal(g.street.pistol.age, Infinity)
}
{
  const g = create(true)
  step(g, { press: true })
  advance(g, 3)
  step(g, { swap: true })
  advance(g, 42)
  assert.equal(g.street.pistol.serial, 0, 'switch cancels pending shot')
}
{
  const g = create(true, 21)
  const p = g.player
  const before = p.position.clone()
  step(g, { dash: true, x: 1 })
  assert.ok(p.roll > 0)
  step(g, { press: true })
  advance(g, 26)
  assert.ok(Math.abs(p.position.distanceTo(before) - 2) < 1e-5)
  advance(g, 16)
  assert.equal(g.street.pistol.serial, 0, 'no firing while tucked')
  advance(g, 7)
  assert.equal(p.roll, -1)
  assert.equal(g.street.pistol.serial, 1, 'a tap even early in the dodge is buffered')
  g.travel(0)
  step(g, { jump: true })
  step(g, { dash: true })
  assert.equal(p.roll, -1, 'air dash')
  g.travel(0)
  step(g, { dash: true })
  step(g, { swap: true })
  assert.equal(p.roll, -1, 'swapping cancels the roll')
}
// A missed shot stops at the first building. No ray through the smithy.
{
  const gun = new CityPistol()
  for (let i = 0; i < 12; i++) {
    gun.tick(1 / 120)
    gun.aimAt(1 / 120, i === 0, new Vector3(3, 0, -4.3), Math.PI / 2, Math.PI / 2, [], undefined, false)
  }
  assert.ok(Math.abs(gun.end.x - 5.9) < 1e-6)
}
console.log(
  'City controls · free pivots, contact, hit-stop, aim priority, occlusion, tap, roll and interruptions passed',
)
