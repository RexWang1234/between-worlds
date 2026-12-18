import assert from 'node:assert/strict'
import { CityGame, neutral, courts } from '../src/city-game.ts'
import { skillDefs } from '../src/city-skills.ts'
import { skillEffects } from '../src/city-skill-fx.ts'
import { Scene, Vector3 } from 'three/webgpu'

const setup = (tech = false, positions = []) => {
  const g = new CityGame()
  g.night = g.tech = tech
  g.travel(21)
  if (positions.length) {
    g.player.reset(39, 0, tech)
    positions.forEach(([x, z, kind = 'beetle'], i) => g.fight.place(6 + i, courts[2], kind, x, z, 1, true))
  }
  const cues = []
  g.cue = (k) => cues.push(k)
  const tick = (buttons = {}, n = 1) => {
    for (let i = 0; i < n; i++) g.step(1 / 120, { ...neutral(), ...buttons })
  }
  return { g, tick, cues, foes: g.fight.foes.slice(6, 9) }
}

for (const tech of [false, true]) {
  // Come in at speed from the actual starting position. U can be tapped
  // during L's first frame or timed to catch the enemy on the way down.
  for (const delay of [1, 12, 26, 40, 55]) {
    const { g, cues, tick } = setup(tech)
    tick({ run: true, z: -1 }, 145)
    tick({ airCut: true })
    tick({}, delay - 1)
    tick({ pierce: true })
    tick({}, 38 + (delay < 33 ? 33 - delay : 0))
    assert.deepEqual(
      cues.filter((k) => ['spin', 'pierce'].includes(k)),
      ['spin', 'pierce'],
    )
    assert.equal(g.street.combo, 3)
    assert.equal(g.fight.kills, 1)
    assert.equal(g.combo.count, 2)
    assert.equal(g.combo.last, '凌空追击')
    assert.ok(g.skills.cast.hit)
    assert.ok(g.skills.cast.lift > 0 || delay > 43)
    assert.ok(g.skills.cooldown.spin > 1 && g.skills.cooldown.pierce > 2)
    tick({ swap: true })
    assert.equal(g.skills.action, null)
    tick({ pierce: true })
    tick({ airCut: true })
    assert.equal(g.skills.cast, null, 'switch keeps cooldown')
    g.travel(21)
    assert.deepEqual(g.skills.cooldown, { spin: 0, pierce: 0, drop: 0 })
  }
  {
    const { g, tick, foes } = setup(tech, [
      [0, -1.6],
      [0, -4.6],
      [2.3, -2],
    ])
    tick({ pierce: true, z: -1 })
    tick({}, 29)
    assert.deepEqual(
      foes.map((f) => f.damage),
      [45, 45, 0],
    )
    assert.equal(g.combo.count, 1)
    assert.equal(g.street.combo, 2)
    assert.ok(g.fight.freeze > 0)
    const at = g.skills.cast.age
    tick()
    assert.equal(g.skills.cast.age, at, 'pause keeps the contact pose')
    tick({}, 65)
    assert.equal(g.street.combo, 2)
    assert.equal(g.skills.cast, null)
    assert.equal(g.fight.facing, undefined, 'skill releases facing on recovery')
  }
  {
    const { tick, foes, g } = setup(tech, [
      [-2.2, 0],
      [2.2, 0],
    ])
    tick({ x: 1, pierce: true })
    tick({ x: 1 }, 22)
    tick({ x: -1 }, 18)
    assert.deepEqual(
      foes.slice(0, 2).map((f) => f.damage),
      [45, 0],
      'turn before release',
    )
    assert.ok(Math.sin(g.skills.cast.heading) < -0.94)
    tick({ x: 1 }, 35)
    assert.equal(foes[1].damage, 0, 'no hit on recovery')
  }
  {
    const { g, tick, foes } = setup(tech, [
      [1.3, 0],
      [-1.7, 0],
    ])
    tick({ airCut: true })
    tick({}, 17)
    assert.ok(foes[0].velocity.y > 0 && foes[1].velocity.y > 0)
    tick({ swap: true })
    tick({ pierce: true })
    tick({}, 37)
    assert.equal(g.combo.last, '两界合击')
    assert.ok(foes.some((f) => f.damage === 92))
  }
  {
    const { tick, g, foes } = setup(tech, [
      [1.5, 0, 'boss'],
      [-1.6, 0],
    ])
    tick({ airCut: true })
    tick({}, 20)
    assert.ok(foes[0].velocity.y > 0 && foes[0].position.y > foes[0].court.h, 'boss is launched')
    assert.equal(foes[0].damage, 29)
    assert.equal(g.street.combo, 2)
    tick({ jump: true })
    tick({ airCut: true })
    assert.ok(g.street.cutSpent, 'aerial L is independent')
    assert.ok(g.skills.cooldown.spin > 0)
    tick({ pierce: true })
    assert.equal(g.skills.cast, null, 'U stays grounded')
  }
  for (const interrupt of [{ jump: true }, { dash: true }, { swap: true }]) {
    const { tick, g, cues } = setup(tech)
    tick({}, 26)
    tick({ pierce: true })
    tick({ airCut: true })
    tick(interrupt)
    tick({}, 80)
    assert.ok(!cues.includes('pierce') && !cues.includes('spin'))
    assert.equal(g.skills.cast, null)
    assert.equal(g.skills.cooldown.pierce, 0)
  }
  {
    const { tick, g, cues } = setup(tech)
    tick({}, 26)
    tick({ dash: true, x: 1 })
    tick({ airCut: true })
    tick({}, 70)
    assert.equal(cues.filter((k) => k === 'spin').length, 1, 'tap through a roll')
    assert.equal(g.combo.count, 0)
    assert.equal(g.street.combo, 0)
    tick({ airCut: true })
    tick({}, 70)
    assert.equal(cues.filter((k) => k === 'spin').length, 1, 'cooldown blocks repeats')
    tick({}, 220)
    assert.equal(g.skills.cooldown.spin, 0)
  }
  {
    const { tick, cues } = setup(tech)
    tick({}, 25)
    tick({ pierce: true, attack: true })
    tick({ attack: true }, 37)
    const resumed = tech ? 'shot' : 'slash'
    assert.ok(!cues.includes(resumed))
    tick({ attack: true }, 34)
    assert.ok(cues.includes(resumed), 'held J resumes after U')
  }
}

// The dynamic geometry must stay finite and inside the allocated buffer
// on both a full shot and a point-blank shot against a wall.
const scene = new Scene()
const draw = skillEffects(scene)
const mesh = scene.children[0],
  geo = mesh.geometry
for (const [kind, def] of Object.entries(skillDefs))
  for (const tech of [false, true])
    for (const reduced of [false, true])
      for (const range of [def.range, 0.23])
        for (const age of [0, def.contact - 0.02, def.contact, def.contact + 0.1, def.duration - 0.03]) {
          draw(
            { kind, ...def, range, tech, age, hit: true, heading: 0, lift: 0.42, origin: new Vector3() },
            reduced,
          )
          const attr = geo.getAttribute('position')
          const count = geo.drawRange.count
          assert.ok(count > 0 && count <= geo.index.count)
          for (const i of geo.index.array.subarray(0, count)) {
            assert.ok(i < attr.count && Number.isFinite(attr.getX(i) + attr.getY(i) + attr.getZ(i)))
            if (kind === 'pierce') assert.ok(attr.getZ(i) <= range + 0.0001)
          }
        }
draw(null, false)
assert.equal(mesh.visible, false)
console.log(
  'City skills: launch, pierce, assist, pivot, juggle, cancel, input queue, relay, cooldown, effects OK',
)
