import assert from 'node:assert/strict'
import { CityGame, neutral } from '../src/city-game.ts'
import { CityCombo } from '../src/city-combo.ts'
import { ascent } from '../src/city-map.ts'

function play(spot, hz, duration, input, tech = false) {
  const g = new CityGame()
  g.tech = g.night = tech
  g.travel(spot)
  const history = []
  let frame = 0
  const at = (t) => frame === Math.round(hz * t)
  for (; frame < Math.round(duration * hz); frame++) {
    const { serial, count, score } = g.combo
    g.step(1 / hz, { ...neutral(), ...input(at, frame / hz, g) })
    const c = g.combo
    assert.ok(c.ratio >= 0 && c.ratio <= 1 && c.result >= 0 && c.result <= 1)
    assert.ok(c.moves.length <= 4)
    if (c.serial > serial) {
      assert.equal(c.count - count, c.serial - serial)
      if (c.serial === serial + 1) assert.equal(c.score - score, c.gain)
      history.push(c.last)
    }
  }
  return { g, c: g.combo, history }
}

for (const hz of [30, 60, 120, 144]) {
  for (const tech of [false, true]) {
    // Two enemies and several hit notifications should still count as ONE
    // action each for a vault, an air cut and the relay on the way down.
    const battle = play(
      21,
      hz,
      2.35,
      (at, t) => ({
        z: t < 1.27 ? -1 : 0,
        run: true,
        jump: at(0.9) || at(1.29),
        airCut: at(1.4),
        swap: at(1.58),
        press: at(1.8),
      }),
      tech,
    )
    assert.deepEqual(battle.c.moves, [
      tech ? '反冲跃' : '踏敌',
      tech ? '旋刃脉冲' : '凌风斩',
      '空中切界',
      '两界合击',
    ])
    assert.equal(battle.g.fight.kills, 2)
    assert.equal(battle.c.count, 4)
    assert.equal(battle.c.score, 1400)
    assert.ok(battle.c.record)
    battle.g.travel(1)
    assert.equal(battle.c.count, 0)
    assert.equal(battle.c.ratio, 0)
    assert.equal(battle.c.best, 1400)

    // From the canal to the inn. A short run on dry ground must not
    // break the line between the aerial moves and the facade climb.
    const river = play(
      2,
      hz,
      4.3,
      (at, t) => ({
        z: -1,
        run: true,
        skill: t >= 0.88 && t < 2.2,
        jump: at(0.48) || at(0.88) || at(2.8) || at(3.06) || at(3.32),
        dash: at(0.67),
        swap: at(1.1),
      }),
      tech,
    )
    assert.equal(river.c.count, 9)
    assert.equal(river.c.score, 2320)
    assert.deepEqual(
      river.history,
      tech
        ? ['喷射掠水', '涡轮出水', '喷射突进', '脉冲空翻', '空中切界', '云中飘', '踏壁纵云', '连檐', '借檐']
        : [
            '水上漂',
            '踏浪跃',
            '凌空疾步',
            '燕返',
            '空中切界',
            '矢量推进',
            '磁靴攀升',
            '磁靴接驳',
            '斜面增压',
          ],
    )

    // One uninterrupted grind is one trick even as the hero changes.
    const rail = play(5, hz, 0.66, (at) => ({ x: -1, swap: at(0.32) }), tech)
    assert.equal(rail.c.count, 1)
    assert.equal(rail.c.last, tech ? '磁轨滑行' : '踏索')
    assert.equal(rail.c.best, 0)
    const wall = play(
      23,
      hz,
      1.68,
      (at) => ({
        z: -1,
        run: true,
        jump: at(0) || at(0.25) || at(0.5),
      }),
      tech,
    )
    assert.deepEqual(wall.history, tech ? ['磁靴攀升', '磁靴接驳', '斜面增压'] : ['踏壁纵云', '连檐', '借檐'])
  }

  // Real roof-to-roof route. No enemies, synthetic events or position edits.
  const edges = [9.8, 5.6, 2.05, -6.95, -16.1]
  let next = 0,
    takeoff = 0
  const tower = play(1, hz, 5.8, (_, t, g) => {
    const jump = g.player.grounded && g.player.position.z <= edges[next]
    if (jump) {
      next++
      takeoff = t
    }
    const again = next !== 2 && Math.round((t - takeoff) * hz) === Math.round(hz * 0.3)
    return { z: -1, run: true, jump: jump || again, swap: again }
  })
  assert.equal(tower.g.player.surface, ascent.at(-1))
  assert.equal(tower.c.count, 14)
  assert.equal(tower.c.score, 2430)
  for (let i = 0; i < hz * 3; i++) tower.g.step(1 / hz, neutral())
  assert.ok(tower.c.result > 0 && tower.c.ratio === 0)
  for (let i = 0; i < hz * 2; i++) tower.g.step(1 / hz, neutral())
  assert.equal(tower.c.count, 0)
  assert.equal(tower.c.best, 2430)

  // Empty swipes and ground swaps cannot fund a score. Holding jump
  // motionless at the apex cannot earn a sustained glide, either.
  const empty = play(0, hz, 2, (at, t) => ({
    swap: t < 0.25,
    jump: at(0.5),
    airCut: at(0.7),
    skill: t >= 0.5,
  }))
  assert.equal(empty.c.serial, 0)

  // A spin renamed midair by the realm swap is still just one rotation.
  const spin = play(6, hz, 0.9, (at) => ({
    x: -1,
    run: true,
    jump: at(0.45),
    dash: at(0.53),
    swap: at(0.72),
  }))
  assert.deepEqual(spin.c.moves, ['借檐', '凌空回身', '凌空疾步', '空中切界'])
  assert.equal(spin.c.count, 4)
}

// Aliases across realms share an identity. Rejected repeats cannot renew
// the timer, and damage ends the chain without losing a page-local best.
const c = new CityCombo()
c.trick('wall', '踏壁纵云')
c.tick(0.8)
c.trick('airSwap', '空中切界')
c.tick(1.9)
const left = c.ratio
c.trick('wall', '磁靴攀升')
c.trick('airSwap', '空中切界')
assert.equal(c.ratio, left)
assert.equal(c.count, 2)
const best = c.best
c.contact('hurt')
assert.equal(c.ratio, 0)
assert.equal(c.result, 1)
c.tick(0.1)
c.trick('flip', '燕返')
assert.equal(c.result, 0)
assert.equal(c.count, 1)
assert.equal(c.record, false)
assert.equal(c.best, best)
c.tick(2.61)
assert.equal(c.count, 0)
assert.equal(new CityGame().combo.best, 0)
console.log(
  'City Combo · air cuts, relay, roof chains, water, rails, walls, anti-spam, timeout and reset passed at 30–144 Hz',
)
