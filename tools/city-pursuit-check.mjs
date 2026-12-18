import assert from 'node:assert/strict'
import { CityGame, neutral } from '../src/city-game.ts'

const tick = (g, controls = {}) => g.step(1 / 120, { ...neutral(), ...controls })
function practice(tech, close = true) {
  const g = new CityGame()
  g.tech = g.night = tech
  g.street.practice = true
  g.travel(3)
  if (close) g.player.reset(0, 1.45, tech)
  return { g, f: g.fight.foes[0] }
}
for (const tech of [false, true]) {
  for (const at of [8, 22, 38, 51, 67, 84]) {
    const { g, f } = practice(tech)
    const hits = []
    // Include a K pressed while L is still winding up as well as a late chase.
    for (let i = 0; i < 210; i++) {
      const hp = f.hp
      tick(g, { airCut: i === 0, jump: i === at, attack: i >= at && i < at + 80, drop: i === at + 59 })
      if (hp === f.hp) continue
      if (hits.length === 1 || hits.length === 2) {
        assert.ok(g.pursuit && !g.player.grounded, 'player must follow the target up')
        assert.ok(f.position.y > f.court.h + 0.1 && g.player.position.y > f.court.h + 0.1)
      }
      hits.push(hp - f.hp)
    }
    assert.deepEqual(hits, tech ? [29, 25, 25, 86] : [29, 26, 32, 86])
    assert.equal(g.combo.count, 4)
    assert.equal(g.combo.last, '凌空重砸')
    assert.equal(g.pursuit, false)
    assert.equal(f.position.y, f.court.h)
  }
  for (const period of [6, 10, 18]) {
    const { g } = practice(tech)
    for (let i = 0; i < 113; i++) {
      const tap = i >= 25 && (i - 25) % period === 0
      tick(g, { airCut: i === 0, jump: i === 25, press: tap, attack: tap })
    }
    assert.equal(g.airHits, 2, 'a tap buffered before the second contact must not create a third hit')
  }
  {
    const { g } = practice(tech, false)
    tick(g, { jump: true })
    for (let i = 0; i < 25; i++) tick(g)
    tick(g, { press: true })
    assert.ok(g.player.diving && !g.pursuit, 'ordinary J still dives')
  }
  for (const reduced of [false, true]) {
    const { g, f } = practice(tech, false)
    g.reduced = reduced
    let finale = 0
    g.cue = (kind) => {
      if (kind === 'finish-chief') finale++
    }
    for (let n = 0; n < 370; n++)
      for (let j = 0; j < 2; j++) {
        const edge = j === 0
        tick(g, {
          run: n < 46,
          z: n < 46 ? -1 : 0,
          airCut: edge && n === 46,
          jump: edge && n === 60,
          attack: (n >= 60 && n < 90) || n >= 125,
          drop: edge && n === 85,
          swap: edge && n === 125,
          pierce: edge && n === 134,
        })
        if (g.finishAge === 0) {
          assert.equal(g.finishTech, !tech)
          assert.ok(g.finishAt.distanceTo(f.position) < 0.1)
          if (!tech) {
            assert.equal(g.combo.count, 8)
            assert.equal(g.street.combo, 9)
          }
        }
      }
    assert.equal(finale, 1)
    assert.ok(g.street.victory)
    g.travel(3)
    assert.equal(g.finishAge, 1)
    assert.equal(f.hp, 310)
    assert.equal(g.airHits, 0)
    assert.ok(!g.street.victory && !g.pursuit)
  }
  for (const side of [-1, 1]) {
    const g = new CityGame()
    g.tech = g.night = tech
    g.travel(23)
    let wall = false,
      kicked = false
    for (let i = 0; i < 195; i++) {
      tick(g, { z: i < 62 ? -1 : 0, x: i < 62 ? side : 0, run: true, jump: i === 0 || i === 62 })
      wall ||= g.player.traverse
      kicked ||= g.player.flow === 'rebound'
    }
    assert.ok(wall && kicked && g.player.grounded)
    assert.equal(g.combo.count, 2)
  }
}
console.log(
  'City pursuit • early and late chase, rapid taps, slam, ordinary dive, relay, finale, walls and reset passed',
)
