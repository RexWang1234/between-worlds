// Fixed-step simulation with the same movement, attack and hand-off inputs
// as the arcade. Artificial placements isolate one impact at a time.
import assert from 'node:assert/strict'
import { Vector3 } from 'three/webgpu'
import { Skirmish } from '../src/run-combat.ts'
import { course } from '../src/run-course.ts'
import { StreetGame, emptyInput } from '../src/run-game.ts'

const dt = 1 / 120
function fixture(x = 5, z = 0, blocks = [], mode = 'free') {
  const fight = new Skirmish(blocks)
  fight.reset(mode)
  const events = []
  const input = {
    position: new Vector3(x, 0, z),
    angle: Math.PI / 2,
    attack: false,
    grounded: true,
    dash: -1,
    future: false,
    slam: false,
    diving: false,
  }
  fight.onEvent = (name, point) => {
    events.push(name)
    assert.ok(point.toArray().every(Number.isFinite))
  }
  const tick = () => {
    if (fight.freeze > 0) fight.freeze = Math.max(0, fight.freeze - dt)
    else {
      fight.step(dt, input)
      if (fight.facing !== undefined) input.angle = fight.facing
      input.slam = false
    }
  }
  const until = (goal, seconds = 3) => {
    for (let i = 0; i < seconds / dt && !goal(); i++) tick()
    assert.ok(goal(), 'Timeout: ' + goal + ' with ' + events.join())
  }
  const wait = (seconds) => {
    for (let i = 0; i < Math.round(seconds / dt); i++) tick()
  }
  const count = (cue) => events.filter((e) => e === cue).length
  return { fight, input, tick, wait, until, count, foe: fight.foes[0] }
}
{
  const { fight, input, tick, until, wait, count, foe } = fixture()
  assert.equal(fight.foes.filter((f) => f.visible).length, 5)
  input.attack = true
  tick()
  input.attack = false
  until(() => count('hit') === 1)
  assert.equal(foe.damage, 20)
  input.future = true
  wait(0.2)
  assert.equal(count('hit'), 1)
  input.attack = true
  until(() => count('relay') === 1)
  assert.equal(foe.damage, 39)
  until(() => fight.kills === 1)
  assert.equal(fight.pose.combo, 2)
  assert.equal(count('kill'), 1)
  assert.equal(count('hit'), 3)
  input.attack = false
  wait(9)
  assert.ok(!foe.visible, 'no stationary respawn farming')
  input.position.set(17, 0, 0)
  wait(0.1)
  assert.ok(foe.visible && foe.hp > 0, 'free respawn')
  for (const mode of ['relay', 'sky', 'survival', 'lights', 'race', 'free']) {
    fight.reset(mode)
    assert.equal(fight.hp, 100)
    assert.equal(fight.kills, 0)
    assert.equal(fight.foes[0], foe)
    assert.equal(fight.foes.filter((f) => f.visible).length, { sky: 0, survival: 2, free: 5 }[mode] ?? 3)
  }
}
{
  const { fight, input, until, foe, count } = fixture()
  until(() => foe.phase === 'attack')
  input.dash = 0.1
  until(() => count('dodge') === 1, 0.3)
  assert.equal(fight.hp, 100)
  input.dash = -1
  input.attack = true
  until(() => count('hit') === 1)
  assert.equal(foe.damage, 30, 'perfect dodge boosts the next cut')
  until(() => count('hit') === 2)
  assert.equal(foe.damage, 26, 'bonus spent')
}
{
  const { fight, input, wait, count } = fixture()
  input.diving = true
  input.attack = true
  input.grounded = false
  input.position.y = 1.2
  wait(0.24)
  assert.equal(count('hit'), 0)
  input.position.y = 0
  input.slam = input.grounded = true
  input.diving = input.attack = false
  wait(0.2)
  assert.equal(count('hit'), 1)
  assert.equal(count('slamHit'), 1)
  assert.ok(fight.foes[0].position.y > 0.3)
  assert.equal(fight.foes[0].damage, 54)
}
{
  const { input, fight, foe, wait, count } = fixture(52.4)
  foe.position.set(53.5, 0, 0)
  input.slam = true
  wait(0.36)
  assert.equal(count('wall'), 1)
  assert.equal(fight.kills, 1)
}
{
  const { input, fight, wait, count } = fixture()
  fight.foes[1].position.set(7.86, 0, 0)
  input.slam = true
  wait(0.5)
  assert.equal(count('clash'), 1)
  assert.ok(fight.foes[1].hp < fight.foes[1].maxHp)
}
{
  const barrel = { kind: 'barrel', x: 7.34, z: 0, w: 0.6, d: 0.6, h: 0.85, realm: 1, broken: false, id: 0 }
  const { input, wait, count } = fixture(5, 0, [barrel])
  input.future = input.slam = true
  wait(0.5)
  assert.equal(count('break'), 1, 'launched moth breaks a barrel beyond sword reach')
  assert.ok(barrel.broken)
}
{
  const { fight, until, count } = fixture(27, 0, course(), 'survival')
  until(() => fight.hp === 0, 28)
  assert.ok(count('hurt') > 1)
  assert.ok(count('windup') >= count('hurt'))
}
{
  const { fight, input, until } = fixture(28.65, -2.58, course(), 'survival')
  input.position.y = 2.26
  until(() => fight.hp < 100, 8)
  assert.ok(
    fight.foes.some((f) => f.position.y > 2.2),
    'enemies follow to a supported rooftop',
  )
}
{
  const game = new StreetGame()
  game.reset('survival')
  const input = emptyInput()
  input.attack = true
  for (let i = 0; i < 60 / dt && !game.complete; i++) game.step(dt, input)
  assert.ok(game.fight.wave >= 2 && game.fight.kills >= 2)
  assert.ok(game.complete, 'standing still must not farm survival indefinitely')
  console.log('Stationary attacks in survival:', game.fight.kills, 'kills in', game.time.toFixed(1), 'seconds')
  game.reset('free')
  input.direction.set(1, 0, 0)
  input.run = true
  let maxSpeed = 0
  for (let i = 0; i < 5 / dt; i++) {
    game.step(dt, input)
    maxSpeed = Math.max(maxSpeed, game.player.gait.speed)
  }
  assert.ok(game.player.position.x > 20 && maxSpeed > 5, 'running through melee must preserve momentum')
  assert.ok(game.blocks.some((b) => b.broken) && game.score > 0)
}

// The arena lets the player roam the full street. Check for safe spots
// where circling attackers might get caught underneath the player's deck.
for (const b of course()) {
  if (b.kind === 'spring') continue
  const { fight, input, until } = fixture(b.x, b.z, course(), 'survival')
  input.position.y = b.h
  input.future = b.realm === 1
  until(() => fight.hp < 100, 15)
}

// A simple active strategy tracks the nearest foe and dodges on the
// final telegraph. This deterministic input is a balance check, not a
// prediction of how long a first-time player will last.
{
  const game = new StreetGame(),
    input = emptyInput()
  game.reset('survival')
  input.run = input.attack = true
  let counters = 0
  game.onCue = (e) => {
    if (e === 'dodge') counters++
  }
  for (let i = 0; i < 30 / dt && !game.complete; i++) {
    const p = game.player.position
    const target = game.fight.foes
      .filter((f) => f.hp > 0)
      .sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0]
    input.direction.setScalar(0)
    if (target && target.position.distanceTo(p) > 1.4)
      input.direction.subVectors(target.position, p).setY(0).normalize()
    input.dash = game.fight.foes.some((f) => f.hp && f.phase === 'windup' && f.progress > 0.88)
    game.step(dt, input)
  }
  assert.ok(counters > 0 && game.fight.kills > 4 && game.fight.wave > 2)
  console.log(
    'Target tracking and timed dodges in survival:',
    game.fight.kills,
    'kills in',
    game.time.toFixed(1),
    'seconds',
  )
}
console.log(
  'Street combat: cut timing, dodge, relay, plunge, walls, collisions, destructibles, rooftop chase, waves and sprint OK',
)
