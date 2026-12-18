import assert from 'node:assert/strict'
import { CityGame, courts, neutral } from '../src/city-game.ts'
import { points } from '../src/city-map.ts'

const tick = (game, controls = {}) => game.step(1 / 120, { ...neutral(), ...controls })
const runNorth = { z: -1, run: true }
for (const [i, court] of courts.entries()) {
  if (i === 0) continue
  const game = new CityGame()
  game.travel(court.spot)
  const residents = game.fight.foes.filter((f) => f.court === court && f.visible)
  assert.equal(residents.length, 2)
  // Leaving a public crossing changes neither area nor control. Chasers give up.
  for (let t = 0; t < 520; t++) tick(game, runNorth)
  assert.equal(game.fight.hp, 100)
  assert.equal(game.street.active, -1)
  for (let t = 0; t < 660; t++) tick(game)
  for (const f of residents) {
    assert.ok(f.position.distanceTo(f.home) < 0.3)
    assert.equal(f.phase, 'idle')
  }
  // Double jump -> plunge: keep moving over a live group, then split the pack.
  for (const future of [false, true]) {
    const dive = new CityGame()
    dive.travel(court.spot)
    for (let t = 0; t < 160; t++)
      tick(dive, { ...runNorth, swap: t === 0 && future, jump: t === 30 || t === 60, press: t === 112 })
    assert.equal(dive.street.active, i)
    assert.equal(dive.street.special, future ? '轨道轰击' : '飞瀑斩')
    assert.ok(dive.street.combo >= 2)
  }
}
for (const future of [false, true]) {
  const g = new CityGame()
  g.travel(courts[1].spot)
  for (let t = 0; t < 180; t++) tick(g, { ...runNorth, swap: t === 0 && future, dash: t === 90, press: t === 91 })
  assert.equal(g.street.special, future ? '翻滚快射' : '破风斩')
  assert.ok(g.street.combo > 0)
  const mob = g.fight.foes.find((f) => f.court === courts[1] && f.hp > 0 && f.hp < f.maxHp)
  assert.ok(mob)
  const hp = mob.hp
  // Back out and resume with the same opponent in the other era.
  for (let t = 0; t < 440; t++) tick(g, { z: 1, run: true, swap: t === 50 })
  assert.equal(g.street.combo, 0)
  assert.equal(mob.hp, hp)
  assert.equal(mob.phase, 'idle')
}

// Launch from a shop ridge and switch during the first jump. A single drop
// into the central practice fight should catch both guards without a teleport.
const vault = new CityGame()
vault.travel(6)
for (let t = 0; t < 228; t++)
  tick(vault, { x: -1, run: true, jump: t === 54 || t === 87, swap: t === 71, press: t === 147 })
assert.equal(vault.street.special, '轨道轰击')
assert.equal(vault.street.combo, 2)
assert.equal(vault.inRing, true)
assert.equal(vault.tech, true)
assert.equal(vault.night, true)
// Approach an enemy with the movement keys, borrow its head for a vault,
// and descend onto the group. A grounded reset is required before repeating.
for (const tech of [false, true])
  for (const spot of [20, 21, 22]) {
    const game = new CityGame()
    game.travel(spot)
    let vaulted = false
    for (let i = 0; i < 285; i++) {
      if (i === 155) assert.ok(game.vaultTarget)
      tick(game, {
        z: i < 154 ? -1 : 0,
        run: true,
        swap: i === 0 && tech,
        jump: i === 108 || i === 155,
        press: i === 198,
      })
      if (game.player.flow === 'vault') {
        vaulted = true
        assert.equal(game.player.cooldown, 0)
        assert.equal(game.vaultTarget, undefined)
      }
    }
    assert.ok(vaulted)
    assert.equal(game.street.special, tech ? '轨道轰击' : '飞瀑斩')
    assert.ok(game.street.combo >= 3)
  }
const g = new CityGame()
const { street, fight } = g
const at = g.player.position
const approach = (q, attack = true) => {
  const x = q.x - at.x,
    z = q.z - at.z,
    d = Math.hypot(x, z)
  return { run: true, x: d > 1.15 ? x / d : 0, z: d > 1.15 ? z / d : 0, attack: attack && d < 2.2 }
}
// Clear each group using keyboard movement and attacks, with no changes to HP,
// enemy AI or wave timers. Swapping after a hit should produce a relay.
let relay = false,
  pulse = false,
  interrupted = false
for (const i of [3, 1, 2, 0]) {
  const court = courts[i]
  g.travel(court.spot)
  const waves = new Set()
  for (let t = 0; t < 2700 && !(i === 0 ? street.victory : street.cleared.has(i)); t++) {
    const foes = fight.foes.filter((f) => f.court === court && f.hp > 0)
    foes.sort((a, b) => a.position.distanceTo(at) - b.position.distanceTo(at))
    const switchDuringPulse = !pulse && fight.foes[0].surging
    if (switchDuringPulse) pulse = true
    tick(g, { ...approach(foes[0]?.position ?? court), swap: switchDuringPulse || (i === 3 && t % 70 === 1) })
    if (pulse && !fight.foes[0].surging && fight.foes[0].phase === 'hit' && street.special === '两界合击')
      interrupted = true
    assert.ok(fight.hp > 0)
    if (street.active === i && street.remaining) waves.add(street.wave)
    if (street.special === '两界合击') relay = true
    if (fight.foes[0].surging) {
      assert.equal(i, 0)
      assert.equal(fight.foes[0].range, 3.95)
    }
  }
  if (i) {
    assert.ok(street.cleared.has(i))
    assert.deepEqual([...waves], [1, 2])
    assert.equal(g.tours.balance, street.cleared.size)
    assert.equal(street.bossReady, street.cleared.size === 3)
  }
}
assert.ok(relay && pulse && interrupted)
assert.equal(street.wins, 1)
assert.ok(street.victory)
assert.equal(g.tours.balance, 5)
const hp = fight.hp
for (let n = 0; n < 800; n++) tick(g, approach(courts[0], false))
assert.equal(g.tours.balance, 5)
assert.equal(fight.hp, hp)
assert.equal(street.remaining, 0)
tick(g, { interact: true })
assert.equal(street.victory, false)
assert.equal(street.cleared.size, 0)
assert.equal(street.wins, 1)
assert.equal(g.tours.balance, 5)
assert.equal(fight.hp, hp)
assert.equal(street.remaining, 2)
g.travel(courts[1].spot)
for (let t = 0; t < 200; t++) tick(g, runNorth)
for (let t = 0; t < 4300 && fight.hp > 0; t++) tick(g)
assert.equal(fight.hp, 0)
for (let t = 0; t < 350; t++) tick(g)
assert.equal(fight.hp, 100)
assert.equal(at.z, points[courts[1].spot].z)
assert.equal(street.active, -1)
console.log(
  'City streets · safe passage, pursuit, dash cuts, vault to plunge, rooftop plunge, relay, 6 waves, boss interruption, rewards, replay and recovery passed',
)
