// Exercise the same clock and Rapier slide as the game, without a renderer.
import assert from 'node:assert/strict'
import { Vector3 } from 'three/webgpu'
import { Combat } from '../src/combat.ts'
import { DEFAULT_LAB, Locomotion } from '../src/locomotion.ts'
import { createMotion, groundPoint } from '../src/bridge.ts'

const hero = await createMotion(groundPoint(836, 579))
const idle = new Vector3()
for (const hz of [20, 30, 60, 120]) {
  const fight = new Combat()
  const gait = new Locomotion()
  const events = []
  let future = false
  fight.onCue = (cue) => events.push(cue)
  const step = (attack = false, direction = idle) => {
    fight.advance(hero.position, direction, 'walk', 1 / hz, DEFAULT_LAB, gait, hero.slide, attack, future)
    assert.ok(Number.isFinite(gait.angle))
  }
  const wait = (time) => {
    for (let i = 0; i < Math.round(time * hz); i++) step()
  }
  const until = (condition, attack = false) => {
    for (let i = 0; i < 30 * hz && !condition(); i++) step(attack)
    assert.ok(condition(), 'Timeout waiting for ' + condition)
  }
  hero.reset()
  const origin = hero.position.clone()
  fight.dodge()
  for (let i = 0; i < hz * 0.5; i++) step(false, i === 0 ? new Vector3(-1, 0, 0) : idle)
  assert.ok(Math.abs(hero.position.distanceTo(origin) - 1.95) < 0.055, 'Dash length')
  fight.dodge()
  wait(0.45)
  assert.equal(events.filter((x) => x === 'dash').length, 1, 'Ignore early repeat')
  // Hit a real rail, then attempt to dash through it once more.
  const towardRail = new Vector3(0, 0, 1)
  for (let i = 0; i < 3 * hz; i++) {
    if (i % hz === 0) fight.dodge()
    step(false, towardRail)
  }
  assert.ok(hero.position.z < 2.36 && hero.position.z > 1.68, 'Dash stayed on the bridge')

  hero.reset()
  fight.toggle(hero.position)
  until(() => fight.enemy.phase === 'windup' && fight.enemy.progress > 0.84)
  fight.dodge()
  wait(0.52)
  assert.equal(fight.hp, 100, 'Timed dodge prevents damage')
  until(() => fight.state === 'lost')
  assert.equal(fight.hp, 0)
  assert.equal(fight.enemy.visible, false)
  fight.toggle(hero.position)
  until(() => fight.enemy.phase === 'windup')
  fight.attack()
  until(() => fight.enemy.flash > 0)
  const hp = fight.enemyHP
  future = true
  wait(0.35)
  assert.equal(fight.enemyHP, hp, 'No duplicate damage')
  assert.equal(fight.enemyMax - hp, 20)
  fight.attack()
  until(() => fight.enemyHP < hp)
  assert.equal(hp - fight.enemyHP, 36, 'Relay rewards exactly one second cut')
  assert.equal(events.filter((x) => x === 'relay').length, 1)
  until(() => fight.state === 'level', true)
  assert.equal(events.filter((x) => x === 'relay').length, 1)
  assert.equal(fight.level, 2)
  until(() => fight.state === 'won', true)
  assert.equal(fight.enemyHP, 0)
  assert.equal(events.filter((e) => e === 'win').length, 1)
  fight.toggle(hero.position)
  wait(0.5)
  fight.toggle(hero.position)
  wait(3)
  assert.equal(fight.state, 'explore')
  assert.equal(fight.enemy.visible, false)
  assert.equal(fight.pose.ready, 0)
  console.log(hz + ' Hz: dash, rail, evade, defeat, retry, two waves, single hits, relay and free exploration OK')
}
hero.dispose()

// Far from the bridge, the room chooses its own footprint. Simulate a wall
// with a constrained push and check that the controller remains authoritative.
const encounters = ['moth', 'beetle', 'wisp']
function wilderness(
  hz,
  kind,
  { pack = [], att = 0, def = 0, hp = 100, evade = false, position = new Vector3(16, 0, -11) } = {},
) {
  const fight = new Combat(),
    gait = new Locomotion()
  const events = [],
    waves = [],
    threats = []
  fight.onCue = (cue) => {
    events.push(cue)
    if (cue === 'windup') threats.push([fight.enemy.kind, fight.enemy.range, fight.enemy.halfAngle])
  }
  let count = 0
  fight.constrain = (p) => {
    count++
    p.x = Math.min(21, p.x)
  }
  fight.attackBonus = att
  fight.defense = def
  const anchor = position.clone().add(new Vector3(3.1, 0, 0))
  const dungeon = kind === 'dungeon'
  fight.encounter(dungeon ? 'dungeon' : 'wild', position, anchor, hp, dungeon ? 'moth' : kind, pack)
  assert.equal(fight.hp, hp)
  assert.equal(fight.enemy.position.x, anchor.x)
  const slide = (delta) => {
    delta.x = Math.min(delta.x, 21 - position.x)
    position.add(delta)
    return delta
  }
  let t = 0
  for (; fight.active && t < 40 * hz; t++) {
    const enemy = fight.enemy
    if (enemy.visible) {
      waves[enemy.wave - 1] = enemy.kind
      assert.ok(Math.abs(enemy.position.z + 11) < 1e-3, 'No clamp to bridge bounds in the field')
    }
    if (evade && enemy.phase === 'windup' && enemy.progress > 0.86) fight.dodge()
    fight.advance(position, idle, 'walk', 1 / hz, DEFAULT_LAB, gait, slide, true)
    assert.ok(position.x <= 21.000001)
  }
  assert.ok(t < 40 * hz, kind + ' encounter timed out')
  assert.ok(count > 0, 'Map constraint never used')
  const final = fight.state
  for (let i = 0; i < hz * 2; i++)
    fight.advance(position, new Vector3(-1, 0, 0), 'walk', 1 / hz, DEFAULT_LAB, gait, slide, false)
  assert.equal(fight.state, final, 'Results persist until the map handles them')
  assert.equal(events.filter((c) => c === 'win' || c === 'loss').length, 1)
  assert.equal(fight.kills, events.filter((c) => c === 'level' || c === 'win').length)
  return { fight, events, threats, waves }
}

for (const hz of [20, 30, 60, 120]) {
  const arcs = []
  for (const kind of encounters) {
    const { fight, threats } = wilderness(hz, kind)
    assert.equal(fight.mode, 'wild')
    assert.equal(fight.kills, 1)
    assert.equal(fight.state, 'won')
    assert.ok(fight.hp > 0 && fight.hp < 100)
    arcs.push(threats[0][2])
  }
  assert.equal(new Set(arcs).size, 3, 'Different attack footprints')
  const pack = wilderness(hz, 'moth', { pack: ['beetle', 'wisp'], att: 6, def: 4 })
  assert.deepEqual(pack.waves, encounters)
  assert.equal(pack.fight.kills, 3)
  const low = wilderness(hz, 'beetle', { hp: 12 })
  assert.equal(low.fight.state, 'lost')
  assert.equal(low.fight.kills, 0)
  assert.equal(low.fight.hp, 0)
  const guarded = wilderness(hz, 'dungeon', { att: 6, def: 4 })
  assert.deepEqual(guarded.waves, ['beetle', 'wisp', 'boss'])
  assert.equal(guarded.fight.state, 'won')
  assert.equal(guarded.fight.kills, 3)
  const agile = wilderness(hz, 'dungeon', { evade: true })
  assert.equal(agile.fight.state, 'won')
  assert.ok(agile.threats.some(([kind, , angle]) => kind === 'boss' && angle === Math.PI))
  assert.equal(agile.fight.hp, 100, 'A well timed dodge should preserve health')
  console.log(hz + ' Hz: wilderness, three-species pack, equipped dungeon and no-hit boss clear OK')
}
