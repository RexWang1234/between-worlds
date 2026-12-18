import assert from 'node:assert/strict'
import { Box3, Group, Scene, Vector3 } from 'three/webgpu'
import { CityGame, neutral } from '../src/city-game.ts'
import { findLantern, lanterns } from '../src/city-lanterns.ts'
import { sites } from '../src/city-map.ts'

for (const tech of [false, true]) {
  const scene = new Scene()
  const shops = ['灵兽铺', '百草堂'].map((name) => {
    const site = sites.find((s) => s.names[0] === name)
    const model = new Group()
    model.position.set(site.x, 0, site.z)
    scene.add(model)
    return { site, model }
  })
  lanterns(scene, tech)
  scene.updateMatrixWorld()
  for (const { site, model } of shops) {
    assert.equal(model.children.length, 1, 'lamp follows the building when it is cut away')
    const sign = model.children[0]
    const feet = new Box3().setFromObject(sign)
    assert.ok(feet.min.y > 2 && feet.max.y < site.h, 'head clearance and eaves')
    const at = sign.getWorldPosition(new Vector3())
    for (const run of [true, false]) {
      const game = new CityGame()
      game.tech = game.night = tech
      game.travel(17)
      const p = game.player
      if (site.x > 0) p.reset(site.x, at.z + 1.01, tech)
      assert.equal(findLantern(p), undefined)
      for (let i = 0; i < 138; i++) {
        if (i === 35) {
          const a = findLantern(p)
          assert.equal(a?.site, site)
          assert.ok(at.distanceTo(a) < 1e-6, 'art and movement anchors match')
        }
        game.step(1 / 120, { ...neutral(), z: -1, run, jump: i === 0 || i === 35 })
        if (i === 35) {
          assert.equal(p.flow, 'lantern')
          assert.equal(p.lamp, undefined, 'no second kick during the same flight')
          assert.equal(p.cooldown, 0)
        }
      }
      assert.ok(game.tricks.has(tech ? '磁灯弹射' : '踏灯摘月'))
      assert.ok(p.grounded && p.surface === site, 'two jumps reach the roof')
      assert.equal(p.lamp, undefined)
      p.grounded = false
      p.position.copy(at)
      p.diving = true
      assert.equal(findLantern(p), undefined)
      p.diving = false
      p.position.z -= 1.6
      assert.equal(findLantern(p), undefined, 'behind facade')
      p.position.copy(at).y += 1
      assert.equal(findLantern(p), undefined, 'over eaves')
    }
  }
}
console.log(
  'City lanterns · both markets and realms, walk/sprint approaches, single kick, sign placement and headroom OK',
)
