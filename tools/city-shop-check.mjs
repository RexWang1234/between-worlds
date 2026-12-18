import assert from 'node:assert/strict'
import { Scene } from 'three/webgpu'
import { CityGame, neutral } from '../src/city-game.ts'
import { companionModels, follower } from '../src/city-companions.ts'

const game = new CityGame()
const t = game.tours
const scene = new Scene()
const follow = follower(scene, game, companionModels())
function tick(input) {
  game.step(1 / 60, { ...neutral(), ...input })
  for (const snap of [true, false]) {
    follow(game.time, 1 / 60, snap)
    scene.updateMatrixWorld()
    let count = 0
    scene.traverseVisible((m) => {
      if (!m.isMesh) return
      assert(m.matrixWorld.elements.every(Number.isFinite))
      count++
    })
    assert.equal(count > 0, t.equipped.has(0))
  }
}
const use = () => tick({ interact: true })

for (let i = 0; i < 2; i++) {
  game.travel(17 + i)
  tick()
  assert.equal(t.vendor, i)
  const initial = t.shopInfo(0).goods
  use()
  assert(!t.equipped.has(i))
  t.cycle(game)
  assert.notEqual(initial, t.shopInfo(0).goods)
  assert.notEqual(t.shopInfo(0).goods, t.shopInfo(1).goods)
  use()
  assert(t.equipped.has(i))
  assert.equal(t.style[i], 1)
  assert.equal(t.balance, 0)
  tick({ swap: true })

  // Previewing a different item or failing to buy it leaves the free one on.
  t.cycle(game)
  assert.equal(t.style[i], 1)
  use()
  assert.equal(t.style[i], 1)
  assert(t.equipped.has(i))
  t.balance = 1
  use()
  assert(t.owned.has(i))
  assert.equal(t.style[i], 0)
  assert.equal(t.balance, 0)
  use()
  assert(!t.equipped.has(i))
  use()
  assert(t.equipped.has(i))
  assert.equal(t.balance, 0)
  t.cycle(game)
  use()
  assert.equal(t.style[i], 1)
}

game.travel(19)
tick()
game.fight.hp = 33
t.cycle(game)
use()
assert.equal(game.fight.hp, 100)
assert.equal(t.balance, 0)
game.travel(21)
tick()
t.cycle(game)
assert.equal(t.vendor, -1)
assert.deepEqual(t.preview, [1, 1])
assert.deepEqual(t.style, [1, 1])
console.log('City shops passed · both realms, preview, free & purchased styles, follower, inn')
