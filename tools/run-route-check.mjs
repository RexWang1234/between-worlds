// End-to-end simulation. Feed the production course only controls, never
// move the runner, delete a foe, advance a timer or grant a goal in a test.
import assert from 'node:assert/strict'
import { StreetGame, Records, emptyInput, timed } from '../src/run-game.ts'
import { gates, lanterns } from '../src/run-course.ts'

const tick = 1 / 120
const game = new StreetGame()
const save = new Map()
const store = { setItem: (k, v) => save.set(k, v), getItem: (k) => save.get(k) ?? null }
const records = new Records(store)
const idle = emptyInput()

function reset(mode, future) {
  game.reset(mode, future)
  for (let f = 0; f < 120; f++) game.step(tick, idle)
  assert.equal(game.state, 'ready')
  assert.equal(
    game.time + game.score + game.trace.length + game.ledges.size + game.flames.size + game.stage + game.chain,
    0,
  )
  assert.ok(!game.turned && !game.blocks.some((b) => b.broken))
  assert.equal(game.future, future)
  assert.equal(game.fight.hp, 100)
  assert.ok(game.player.grounded && !game.player.diving && game.player.dash === -1)
}

function complete(mode, future) {
  reset(mode, future)
  const p = game.player.position
  const outbound = mode === 'sky' ? [3.04, 5.5, 8.65, 13.1, 17.8, 30, 36, 43, 47.75] : [2.4, 12.24]
  const inbound = [16, 6.7]
  let settled = 0
  game.onFinish = () => settled++
  for (let f = 0; !game.complete && f < 120 * 125; f++) {
    const i = emptyInput()
    i.run = true
    if (mode === 'sky' || mode === 'race') {
      const next = game.turned ? inbound : outbound
      i.direction.x = game.turned ? -1 : 1
      if (next.length && (game.turned ? p.x <= next[0] : p.x >= next[0])) {
        i.jump = true
        next.shift()
      }
    } else {
      const relay = mode === 'relay'
      const [x, z, k] = relay ? gates[game.stage] : lanterns.find((_, j) => !game.flames.has(j))
      const d = Math.hypot(x - p.x, z - p.z)
      // Aim with the same eight possible directions as a keyboard.
      if (relay || d > 0.32) {
        const angle = (Math.round((Math.atan2(z - p.z, x - p.x) * 4) / Math.PI) * Math.PI) / 4
        i.direction.set(Math.round(Math.cos(angle)), 0, Math.round(Math.sin(angle))).normalize()
      }
      i.attack = true
      if (relay) {
        i.swap = Boolean(k) !== game.future
        i.jump = game.player.grounded && f % 140 === 0
      } else {
        const nearApex = game.player.vy > 0 && game.player.vy < 0.21
        i.jump = p.y < k && d <= 2.8 && (game.player.grounded || nearApex)
      }
    }
    game.step(tick, i)
  }
  assert.equal(game.state, 'won', mode + ' stuck at ' + p.toArray())
  if (mode === 'sky') assert.equal(game.ledges.size, 12)
  if (mode === 'race') assert.ok(game.turned && p.x <= 1.65)
  if (mode === 'lights') assert.equal(game.flames.size, 13)
  if (mode === 'relay') assert.equal(game.stage, 8)
  const time = game.time
  game.step(tick, { ...idle, dash: true, jump: true })
  assert.equal(settled, 1)
  assert.equal(game.time, time)
  if (timed(mode)) {
    assert.ok(Math.abs(game.trace.length - 12 * time) < 1.01)
    assert.ok(game.trace.every((row) => row.length === 7 && row.every(Number.isFinite)))
    if (mode === 'relay') assert.deepEqual(new Set(game.trace.map((row) => row[5])), new Set([0, 1]))
  }
  if (!future) assert.equal(records.submit(game), true)
  const best = records.get(mode)
  const saved = structuredClone(best)
  reset(mode, future)
  assert.deepEqual(new Records(store).get(mode), saved)
  assert.deepEqual(records.get(mode), saved, 'Reset erased a ghost')
  console.log(mode, future ? 'night' : 'day', time.toFixed(2) + 's', 'clear + reset + record reload OK')
}

for (const mode of ['race', 'sky', 'relay', 'lights']) {
  complete(mode, false)
  complete(mode, true)
}
const original = structuredClone(records.get('race'))
reset('race', false)
game.step(tick, { ...idle, jump: true })
for (let i = 0; i < 120 * 46 && !game.complete; i++) game.step(tick, idle)
assert.equal(game.state, 'lost')
assert.equal(records.submit(game), false)
assert.deepEqual(records.get('race'), original, 'Failed attempt displaced a record')
reset('race', false)
assert.ok(
  [...save.keys()].every((k) => k.startsWith('between-worlds.run.')),
  'Wrong save namespace',
)
console.log('Timeout, restart, story save isolation and loss protection OK')

reset('free', false)
for (let i = 0; i < 120 * 6; i++) game.step(tick, { ...idle, attack: true })
const points = game.score
for (let i = 0; i < 120 * 30; i++) game.step(tick, { ...idle, attack: true })
assert.equal(game.score, points, 'Camping the spawn point must not farm enemies')
assert.equal(game.fight.kills, 1)
reset('sky', false)
for (let i = 0; i < 120; i++) {
  game.step(tick, { ...emptyInput(), jump: i === 0, dash: i === 23 })
  if (game.ledges.size) break
}
assert.equal(game.ledges.size, 1)
assert.equal(game.player.cooldown, 0, 'Landing on a fresh ledge should restore the dash')
console.log('Stationary anti-farming and fresh ledge dash reset OK')
