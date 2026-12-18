import assert from 'node:assert/strict'
import { CityGame, neutral } from '../src/city-game.ts'

const setup = (tech, close = true) => {
  const g = new CityGame()
  g.tech = g.night = tech
  g.street.practice = true
  g.travel(3)
  if (close) g.player.reset(0, 1.45, tech)
  const f = g.fight.foes[0],
    hits = []
  let peak = 0
  const tick = (input = {}, times = 1) => {
    for (let i = 0; i < times; i++) {
      const hp = f.hp
      g.step(1 / 120, { ...neutral(), ...input })
      const y = f.position.y - f.court.h
      peak = Math.max(peak, y)
      if (f.surging) assert.equal(y, 0, 'half-health pulse must wait for landing')
      if (hp !== f.hp) hits.push({ damage: hp - f.hp, y, vy: f.velocity.y, move: g.combo.last })
    }
  }
  return { g, f, tick, hits, peak: () => peak }
}

for (const tech of [false, true]) {
  const jab = tech ? 19 : 20
  for (const interval of [0, 1, 5, 10, 17, 24]) {
    // Even four events delivered by a single rendering frame must stay in order.
    const { g, f, tick, hits, peak } = setup(tech)
    const sequence = ['basic', 'spin', 'basic', 'drop']
    for (let i = 0; i < 214; i++) {
      const commands = sequence.filter((_, j) => j * interval === i)
      tick({
        sequence: commands,
        press: commands.includes('basic'),
        airCut: commands.includes('spin'),
        drop: commands.includes('drop'),
      })
    }
    assert.deepEqual(
      hits.map((h) => h.damage),
      [jab, 29, jab + 6, 86],
      JSON.stringify({ tech, interval, hits }),
    )
    assert.ok(hits[1].vy > 0 && hits[2].y > 0.4 && hits[3].vy < 0 && peak() > 1.1)
    assert.equal(hits[2].move, tech ? '浮空点射' : '浮空追斩')
    assert.equal(hits[3].move, '凌空重砸')
    assert.equal(g.combo.count, 4)
    assert.equal(f.position.y, f.court.h)
    assert.ok(g.street.pulseUsed)
    assert.equal(f.suspended, false)
    g.travel(3)
    assert.equal(f.hp, 310)
    assert.equal(g.street.pulseUsed, false)
    assert.equal(g.combo.count, 0)
    assert.equal(g.skills.cooldown.drop, 0)
  }
  {
    // Start at the actual practice spawn and use held J like the live demo.
    const { tick, hits } = setup(tech, false)
    for (let i = 0; i < 235; i++)
      tick({
        run: i < 92,
        z: i < 92 ? -1 : 0,
        press: i === 92,
        attack: i >= 92 && i < 190,
        airCut: i === 104,
        drop: i === 162,
      })
    assert.deepEqual(
      hits.slice(0, 3).map((h) => h.damage),
      [jab, 29, jab + 6],
    )
    assert.ok(hits.some((h) => h.damage === 86))
  }
  {
    const { g, tick, f, hits } = setup(tech)
    g.fight.surge(f)
    tick({ airCut: true })
    tick({ pierce: true })
    tick({ drop: true })
    tick({}, 20)
    assert.ok(!f.surging && f.velocity.y > 0, 'L breaks the boss windup')
    tick({}, 132)
    assert.deepEqual(
      hits.map((h) => h.damage),
      [29, 68, 86],
    )
  }
  {
    const { g, tick, hits } = setup(tech)
    tick({ drop: true })
    tick({}, 34)
    tick({ swap: true })
    tick({ drop: true })
    tick({}, 40)
    assert.deepEqual(
      hits.map((h) => h.damage),
      [52],
    )
    assert.ok(g.skills.cooldown.drop > 3, 'swap preserves O cooldown')
  }
  for (const interrupt of [{ dash: true, x: 1 }, { jump: true }, { swap: true }]) {
    const { tick, g } = setup(tech)
    tick({ press: true })
    tick({ airCut: true, drop: true })
    tick(interrupt)
    tick({}, 135)
    assert.equal(g.skills.cooldown.spin + g.skills.cooldown.drop, 0, 'interruption discards buffered skills')
  }
}
console.log(
  'Boss combos passed • ordered taps, held J, lift, chase, impact, phase transition, cooldown and interruption on both heroes',
)
