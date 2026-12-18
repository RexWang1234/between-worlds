// The browser bundles the stylesheet. These checks exercise only the ledger.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
const hook = registerHooks({
  load(url, context, next) {
    if (url === new URL('../src/market.css', import.meta.url).href) {
      return { format: 'module', shortCircuit: true, source: '' }
    }
    return next(url, context)
  },
})
const { TradeLedger } = await import('../src/market.ts')
hook.deregister()

const game = new TradeLedger()
assert.equal(game.coins, 120)
assert.equal(game.heal(), false)
assert.equal(game.rest(), false)
game.hp = 13
assert.ok(game.heal())
assert.equal(game.hp, 53)
assert.equal(game.potions, 1)
assert.ok(game.rest())
assert.equal(game.hp, 100)
assert.ok(game.buy('sword'))
assert.equal(game.attackBonus, 6)
assert.equal(game.buy('sword'), false)
assert.equal(game.upgrade('sword'), false)
assert.ok(game.buy('armor'))
assert.equal(game.defense, 4)
assert.equal(game.coins, 2)
assert.equal(game.buy('jade'), false)
assert.equal(game.tradeSupply('buy'), false)
game.hp = 5
assert.equal(game.rest(), false)
assert.equal(game.hp, 5)
assert.ok(game.tradeSupply('sell'))
assert.equal(game.tradeSupply('sell'), false)
assert.equal(game.tradeSupply('shard'), false)
assert.equal(game.potions, 0)

for (const cost of [3, 6, 9]) {
  assert.equal(game.current.cost, cost)
  game.accepted = true
  assert.equal(game.deliver(), false)
  game.shards = cost
  const { coins, potions } = game.current
  const before = game.toJSON()
  assert.ok(game.deliver())
  assert.equal(game.coins, before.coins + coins)
  assert.equal(game.potions, before.potions + potions)
  assert.equal(game.shards, 0)
  assert.equal(game.deliver(), false)
}
assert.equal(game.current.cost, 3)
assert.equal(game.completed, 3)
assert.ok(game.buy('jade'))
game.shards = 18
for (const item of ['sword', 'armor', 'jade']) {
  assert.ok(game.upgrade(item))
  assert.ok(game.upgrade(item))
  assert.equal(game.upgrade(item), false)
}
assert.equal(game.shards, 0)
assert.equal(game.attackBonus, 14)
assert.equal(game.defense, 8)
assert.ok(game.equip('jade'))
assert.equal(game.attackBonus, 10)
assert.equal(game.defense, 6)
assert.ok(game.buy('fox'))
assert.equal(game.companion, true)
assert.equal(game.upgrade('fox'), false)
assert.ok(game.sell('sword'))
assert.equal(game.attackBonus, 0)
assert.equal(game.sell('sword'), false)
assert.ok(game.buy('boots'))
assert.equal(game.boots, true)
game.accepted = true
const saved = JSON.stringify(game)
const restored = new TradeLedger()
restored.load(JSON.parse(saved))
assert.equal(JSON.stringify(restored), saved)
assert.equal(restored.defense, 6)
assert.equal(restored.companion, true)
assert.equal(restored.boots, true)
assert.ok(restored.objective)
restored.load({ coins: -500, potions: -1, hp: 190, gear: { sword: { level: 1e9, worn: true }, unsafeKey: true } })
assert.equal(restored.hp, 100)
assert.equal(restored.attackBonus, 10)
assert.equal(restored.potions, 2)
assert.equal(restored.coins, 120)
assert.equal(restored.companion, false)
assert.equal(restored.objective, '')
console.log('Market: purchases, supplies, inn, repeat commissions, upgrades, equipment, sales and reload OK')
assert.equal(game.earn(3), false)
assert.equal(game.earn(1), true)
assert.equal(game.level, 2)
assert.equal(game.attackBonus, 1)
restored.load(game.toJSON())
assert.equal(restored.level, 2)
assert.equal(restored.earn(40), true)
assert.equal(restored.level, 7)
