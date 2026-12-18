import assert from 'node:assert/strict'
import { CityGame, neutral } from '../src/city-game.ts'
import { points } from '../src/city-map.ts'
import { Guide, categories, marker, chapter } from '../src/city-atlas.ts'
import { routes, lights, waypoints, distance, vendors, pathTo } from '../src/city-tours.ts'

for (const spot of points)
  for (const [i, d] of lights.entries()) {
    const path = waypoints(spot, i)
    assert.equal(distance(path.at(-1), d), 0, spot.label + ' → ' + d.dir)
  }

// Keep the overview quiet while allowing walking directions from every spawn.
for (const [category, group] of categories.entries()) {
  assert.ok(group.spots.length <= 5)
  for (const spot of group.spots) {
    assert.equal(chapter(spot), category)
    for (const from of points) {
      const destination = marker(spot)
      assert.equal(distance(pathTo(from, destination).at(-1), destination), 0)
    }
  }
}
const nav = new CityGame()
nav.travel(21)
const guide = new Guide(nav)
assert.equal(guide.target(nav), 21)
nav.street.cleared.add(2)
assert.equal(guide.target(nav), 20)
nav.street.cleared.add(1)
assert.equal(guide.target(nav), 22)
nav.street.cleared.add(3)
assert.equal(guide.target(nav), 3)
guide.select(nav, 17)
assert.equal(guide.target(nav), 17)
nav.travel(17)
assert.equal(guide.target(nav), 3)
const game = new CityGame(),
  p = game.player.position,
  t = game.tours
assert.equal(game.lens, 'B')
const tick = (controls = {}) => game.step(1 / 120, { ...neutral(), run: true, ...controls })
const until = (x, z, target) => {
  let i = 0
  while (x * (p.x - target) + z * (p.z - target) < 0 && i++ < 4000) tick({ x, z })
  assert.ok(i < 4000, 'blocked at ' + p.toArray())
}
// No teleportation, jumps, or collision overrides on the perimeter.
game.travel(8)
until(0, -1, -70)
until(1, 0, 70)
until(0, 1, 0)
tick({ swap: true })
until(0, 1, 74)
until(-1, 0, -70)
until(0, -1, 0)
assert.equal(t.lit.size, 4)
assert.equal(t.balance, 4)
assert.equal(t.assisted, false)
const best = t.best
assert.ok(best > 0 && best < 95)
game.travel(17)
tick({ interact: true })
assert.equal(t.balance, 3)
assert.ok(t.equipped.has(0))
tick({ swap: true })
assert.ok(t.equipped.has(0))
tick({ interact: true })
assert.ok(!t.equipped.has(0))
tick({ interact: true })
assert.equal(t.balance, 3)
for (const i of [1, 2]) {
  const v = vendors[i]
  game.player.reset(v.x, v.z, game.tech)
  game.fight.hp = 33
  tick({ interact: true })
  assert.equal(t.vendor, i)
}
assert.equal(game.fight.hp, 100)
assert.equal(t.balance, 2)
assert.ok(t.equipped.has(1))
t.restart(p)
assert.equal(t.lit.size, 0)
assert.equal(t.timer, 0)
assert.equal(t.balance, 2)
for (const [index, x, z, target] of [
  [11, -1, 0, -70],
  [10, 0, 1, 74],
  [9, 1, 0, 70],
  [8, 0, -1, -70],
]) {
  game.travel(index)
  until(x, z, target)
}
assert.equal(t.lit.size, 4)
assert.ok(t.assisted)
assert.equal(t.best, best)
assert.equal(t.laps, 2)
game.travel(10)
until(0, -1, 29)
assert.equal(game.night, true)
assert.equal(game.tech, false)
assert.equal(game.protectedTunnel, false)

// Jump thresholds are distances along the input axis. The port run turns east on the awning.
for (const swap of [false, true])
  for (const tech of [false, true]) {
    for (const [index, [edges, singles]] of [
      [[-9.8, -5.6, -2.05, 6.95, 16.1], [2]],
      [
        [-58, -52.5, -42.5, -33.2, -26.9, -15.6],
        [2, 5],
      ],
      [[2, 6.52, 10.15, 17.65], [2]],
      [[-2.3], [1]],
      [[-78, -63.4], []],
    ].entries()) {
      const course = routes[index],
        spot = course.spot
      const g = new CityGame()
      g.tech = g.night = tech
      g.travel(spot)
      const player = g.player,
        pos = player.position
      let next = 0,
        takeoff = -1000
      for (let i = 0; i < 1400 && !g.peak; i++) {
        const north = spot === 14 || spot === 1,
          wharf = spot === 16 && i < 110
        const jump = player.grounded && (north ? -pos.z : pos.x) >= edges[next]
        if (jump) {
          takeoff = i
          next++
        }
        const again = !singles.includes(next) && i - takeoff === (spot === 1 ? 36 : 31)
        g.step(1 / 120, {
          ...neutral(),
          run: true,
          x: north || wharf ? 0 : 1,
          z: north || (wharf && pos.z > 5.55) ? -1 : 0,
          jump: jump || again,
          swap: swap && i - takeoff === 26,
        })
      }
      assert.ok(g.peak, course.names[+tech])
      assert.deepEqual(
        [...g.places],
        course.path.map((s) => s.id),
      )
      assert.ok(g.tours.completed.has(index))
      assert.equal(g.tours.balance, 1)
    }
  }
console.log(
  'City tours passed · ' +
    points.length * lights.length +
    ' routes to lamps, timed and untimed runs, shops, south entrance, 20 traversal runs',
)
