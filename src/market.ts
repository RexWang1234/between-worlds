import './market.css'

export type Shop = 'jewel' | 'gear' | 'supplies' | 'inn' | 'pet'

export const shopNames = {
  jewel: ['玉成坊', '晶核工坊'],
  gear: ['铸剑铺', '武装工坊'],
  supplies: ['百草堂', '补给站'],
  inn: ['听风客栈', '云栖酒店'],
  pet: ['灵兽铺', '飞行器行'],
} as const
const stores = {
  start: {
    jewel: ['山里的碎晶，能把这块玉养得更亮。', '嵌入野外回收的碎晶，核心还能再升两级。'],
    gear: ['试试手感。剑要趁手，甲要合身。', '刀和护甲都能升级，带够碎晶就行。'],
    supplies: ['走山路，药要多备些。零散的碎晶我也收。', '补给箱刚到。剩下的碎晶也可以在这换钱。'],
    inn: ['行囊放这儿吧。还有人等着你捎点东西回来。', '客房已经备好。前台还收到了几单委托。'],
    pet: ['那只系红巾的小白狐，今早就在门口等你。', '这一批飞行器都记得自己的主人。'],
  },
  power: {
    jewel: ['街灯一亮，这玉里竟映出三道印。你瞧。', '晶核里多了三道纹。你那盏灯上也有？'],
    gear: ['听见西埠的船铃了？我得赶着把船钩打好。', '电炉开了！我先替码头把缆钩焊牢。'],
    supplies: ['西埠又通船了，我给船家多包了几帖药。', '冷藏柜总算转起来了。这批药保住了。'],
    inn: ['临水那间给你留着，推窗就能看见渡船。', '走廊的灯亮了。我可算能把手电搁下了。'],
    pet: ['白狐一听见船铃就往西埠跑，连鱼干都忘了。', '刚充上电，小家伙们就接到了老航线的坐标。'],
  },
  end: {
    jewel: ['小满来过了。她要我在玉上刻一朵莲花。', '今早接了笔刻字单。地址是老街十三号。'],
    gear: ['那第二声钟，我撂下锤子才听真切。', '第十三块门牌焊好了。瞧，漆还没干。'],
    supplies: ['矿里出来的孩子嫌药苦，我给他们添了蜜。', '第十三户的药送到了。岑七，这回有人签收了。'],
    inn: ['十三家都来吃早饭了。凳子不够，我坐门槛。', '以前客人总问照片里的老街在哪儿。现在我一指窗外就行。'],
    pet: ['小满刚给白狐的红巾绣了朵莲花。', '听，它正拿翅膀敲窗呢。两短，一长。'],
  },
} as const
const goods = {
  sword: { name: ['问风剑', '弧光刃'], price: 60, shop: 'gear' },
  armor: { name: ['流云甲', '碳纤护甲'], price: 48, shop: 'gear' },
  jade: { name: ['回澜玉', '潮汐晶核'], price: 36, shop: 'jewel' },
  fox: { name: ['红巾白狐', '随行飞行器'], price: 68, shop: 'pet' },
  boots: { name: ['喷火鞋', '喷火鞋'], price: 88, shop: 'pet' },
} as const
type Item = keyof typeof goods
const items = Object.keys(goods) as Item[]
const requests = [
  {
    title: ['重燃引路灯', '重启路标'],
    story: ['引路石灯熄了，守夜人想拿三枚碎晶做灯芯。', '旧路标已经断电，巡夜人需要三枚碎晶。'],
    cost: 3,
    coins: 65,
    potions: 1,
  },
  {
    title: ['药炉生火', '药舱供能'],
    story: ['村医正为采药人熬药，还缺六枚碎晶稳住炉温。', '急救站要给药舱供能，缺六枚碎晶。'],
    cost: 6,
    coins: 110,
    potions: 2,
  },
  {
    title: ['护送归舟', '护航末班艇'],
    story: ['渡船要赶在夜雾前靠岸，船家正找九枚碎晶布阵。', '最后一班巡航艇要穿过雾带，需要九枚碎晶校准雷达。'],
    cost: 9,
    coins: 175,
    potions: 3,
  },
] as const
const saveKey = 'between-worlds.market.v1'
const potency = 40,
  price = 12,
  restCost = 10
const count = (n: unknown, fallback: number) =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : fallback

type Wear = { level: number; worn: boolean }
function upgradeable(id: Item) {
  return id === 'sword' || id === 'armor' || id === 'jade'
}
function power(id: Item, level: number) {
  return {
    attack: id === 'sword' ? 4 + level * 2 : id === 'jade' ? 1 + level : 0,
    defense: id === 'armor' ? 3 + level : id === 'jade' ? (level === 3 ? 2 : 1) : 0,
  }
}
function upgradeCost(level: number) {
  return { coins: level === 1 ? 24 : 40, shards: level * 2 }
}
function salvage(id: Item, level: number) {
  return (goods[id].price + (level > 1 ? 24 : 0) + (level > 2 ? 40 : 0)) / 2
}

// Both eras share one ledger. A purchase in one town equips its counterpart
// in the other. Damage and defense are derived, never loaded from a save.
export class TradeLedger {
  coins = 120
  shards = 0
  potions = 2
  hp = 100
  completed = 0
  experience = 0
  get level() {
    return 1 + Math.floor(this.experience / 4)
  }
  earn(kills: number) {
    const before = this.level
    this.experience = Math.min(24, this.experience + count(kills, 0))
    return this.level > before
  }
  accepted = false
  protected gear: Partial<Record<Item, Wear>> = {}

  get current() {
    return requests[this.completed % requests.length]
  }
  get objective() {
    return this.accepted
      ? '客栈委托 · 碎晶 ' + Math.min(this.shards, this.current.cost) + '/' + this.current.cost
      : ''
  }
  get companion() {
    return !!this.gear.fox?.worn
  }
  get boots() {
    return !!this.gear.boots?.worn
  }

  private stat(which: 'attack' | 'defense') {
    return items.reduce((value, id) => {
      const piece = this.gear[id]
      return piece?.worn ? value + power(id, piece.level)[which] : value
    }, 0)
  }
  get attackBonus() {
    return this.stat('attack') + this.level - 1
  }
  get defense() {
    return this.stat('defense')
  }
  toJSON() {
    const { coins, shards, potions, hp, completed, accepted, gear, experience } = this
    return { coins, shards, potions, hp, completed, accepted, gear, experience }
  }
  protected load(data: ReturnType<TradeLedger['toJSON']>) {
    this.coins = count(data.coins, 120)
    this.shards = count(data.shards, 0)
    this.potions = count(data.potions, 2)
    this.hp = Number.isFinite(data.hp) ? Math.max(0, Math.min(100, data.hp)) : 100
    this.completed = count(data.completed, 0)
    this.experience = Math.min(24, count(data.experience, 0))
    this.accepted = data.accepted === true
    this.gear = {}
    for (const id of items) {
      const piece = data.gear?.[id]
      if (!piece) continue
      const level = Math.max(1, Math.min(count(piece.level, 1), upgradeable(id) ? 3 : 1))
      this.gear[id] = { level, worn: piece.worn === true }
    }
  }
  buy(id: Item) {
    if (this.gear[id] || this.coins < goods[id].price) return false
    this.coins -= goods[id].price
    this.gear[id] = { level: 1, worn: true }
    return true
  }
  sell(id: Item) {
    const piece = this.gear[id]
    if (!piece) return false
    this.coins += salvage(id, piece.level)
    delete this.gear[id]
    return true
  }
  equip(id: Item) {
    const piece = this.gear[id]
    if (!piece) return false
    piece.worn = !piece.worn
    return true
  }
  upgrade(id: Item) {
    const piece = this.gear[id]
    if (!piece || !upgradeable(id) || piece.level >= 3) return false
    const { coins, shards } = upgradeCost(piece.level)
    if (this.coins < coins || this.shards < shards) return false
    this.coins -= coins
    this.shards -= shards
    piece.level++
    return true
  }
  tradeSupply(action: 'buy' | 'sell' | 'shard') {
    if (action === 'buy' && this.coins >= price) {
      this.coins -= price
      this.potions++
    } else if (action === 'sell' && this.potions > 0) {
      this.potions--
      this.coins += price / 2
    } else if (action === 'shard' && this.shards > 0) {
      this.shards--
      this.coins += 10
    } else return false
    return true
  }
  heal() {
    if (this.potions <= 0 || this.hp >= 100) return false
    this.potions--
    this.hp = Math.min(100, this.hp + potency)
    return true
  }
  rest() {
    if (this.hp >= 100 || this.coins < restCost) return false
    this.coins -= restCost
    this.hp = 100
    return true
  }
  deliver() {
    const job = this.current
    if (!this.accepted || this.shards < job.cost) return false
    this.shards -= job.cost
    this.coins += job.coins
    this.potions += job.potions
    this.completed++
    this.accepted = false
    return true
  }
}

const marks = {
  coin: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7.5 16.5 12 12 16.5 7.5 12Z"/><path d="M6 8Q8 5 12 5"/>',
  shard: '<path d="M4 9 12 2 20 9 13 22 7 18Z M4 9 10 11 20 9 M12 2 10 11 13 22 M7 18 10 11"/>',
  sword: '<path d="M6 15 16 4l5-2-1 5L9 18 M4 13l7 7 M3 20l4-4 M2 19l3 3 M9 15l8-9 M3 6h5M5.5 3.5v5"/>',
  armor:
    '<path d="M8 3 3 5 1 11l4 1 1 9h12l1-9 4-1-2-6-5-2-4 4z M6 6l-1 6M18 6l1 6M8 3l4 11 4-11M6 15h12M6 18h12"/>',
  jade: '<circle cx="12" cy="10" r="7"/><circle cx="12" cy="10" r="3.3"/><path d="M10 17v4m2-4v6m2-6v4M11 3V1h2v2M7 8l2-2"/>',
  fox: '<path d="M3 3l7 4q2-1 4 0l7-4-1 8 1 4-9 6-9-6 1-4Z M6 12l4 2m8-2-4 2m-3 3h2M3 20l5-2M16 18l5 2" /><path d="M7 19l4 3 7-3 4 4" stroke="#f8745e" stroke-width="2"/>',
  drone:
    '<path d="M8 10l4-3 4 3 1 5-5 4-5-4Z M7 12 2 10 1 7h5l3 2 M17 12l5-2 1-3h-5l-3 2 M3 14l2 2 M21 14l-2 2"/><circle cx="12" cy="13" r="2"/>',
  boots: '<path d="M5 2h7v8l3 3 6 1v4H4l1-8Z M4 15h10M6 10h6M5 6h7M6 20l-2 3M10 20l-2 3M14 20l-1 2"/>',
  potion: '<path d="M8 3h8v3H8z M9 6v4a6.5 6.5 0 1 0 6 0V6 M9 15h6m-3-3v6 M16 8q4 0 5 4"/>',
  inn: '<path d="M2 19h20 M5 19V9h14v10M2 9h20q-5-1-8-5h-4Q7 8 2 9 M12 4V1 M9 19v-6h6v6 M3 22h18"/>',
  job: '<path d="M5 3h13v15H7a2 2 0 0 0 0 4h12a2 2 0 0 0 0-4 M5 3a2 2 0 0 0-2 2v3h2v12 M8 7h7M8 10h7M8 13h4"/>',
  bag: '<path d="M6 8l2-6 4 2 4-2 2 6 4 10-4 4H6l-4-4Z M6 8h12 M12 8l-3 6 M12 8l3 6 M6 18h12"/>',
  x: '<path d="M5 5l14 14M19 5 5 19"/>',
}
type Mark = keyof typeof marks
function icon(id: Mark) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24">' + marks[id] + '</svg>'
}
function amount(n: number) {
  return icon('coin') + n
}

function stats(id: Item, level: number, future: boolean) {
  if (id === 'fox') return future ? '与白狐相连，自动伴飞' : '跟在你身边，换界后变为飞行器'
  if (id === 'boots') return '仅在未来世界自动悬浮'
  const { attack, defense } = power(id, level)
  return [attack ? '攻击 +' + attack : '', defense ? '防御 +' + defense : ''].filter(Boolean).join('　')
}

type View = Shop | 'bag'
type Link = { id: string; content: string; run: () => string; muted?: boolean; disabled?: boolean }
const titles = { ...shopNames, bag: ['随身行囊', '随身仓库'] } as const
const badges: Record<View, Mark> = {
  jewel: 'jade',
  gear: 'sword',
  supplies: 'potion',
  pet: 'fox',
  inn: 'inn',
  bag: 'bag',
}

// The store and the inventory are two views of the same objects. Only the
// current panel's actions are bound, and no window-level shortcuts are needed.
export class Market extends TradeLedger {
  // The journey owns the story. Resetting the inventory leaves it untouched.
  progress: 'start' | 'power' | 'end' = 'start'
  private readonly panel = document.createElement('dialog')
  private readonly message: (text: string) => void
  private view: View = 'bag'
  private era: 0 | 1 = 0
  private readonly actions = new Map<string, Link>()
  private confirming: Item | 'reset' | null = null
  private storageWarning = false

  constructor(showMessage: (text: string) => void) {
    super()
    this.message = showMessage
    try {
      const data = localStorage.getItem(saveKey)
      if (data) this.load(JSON.parse(data))
    } catch {
      this.storageWarning = true
    }
    this.panel.className = 'market'
    this.panel.setAttribute('aria-labelledby', 'market-title')
    document.body.append(this.panel)
    this.panel.onclick = (event) => {
      if (event.target === this.panel) {
        const r = this.panel.getBoundingClientRect()
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)
          this.close()
        return
      }
      const button = (event.target as Element).closest('button')
      if (!button || button.disabled) return
      if (button.hasAttribute('data-close')) return this.close()
      const id = button.dataset.trade!
      const action = this.actions.get(id)
      if (!action || action.disabled) return
      const text = action.run()
      if (text) this.save()
      this.draw(text, id)
    }
    this.panel.oncancel = (event) => {
      if (this.confirming) {
        event.preventDefault()
        this.confirming = null
        this.draw()
      }
    }
  }

  get opened() {
    return this.panel.open
  }
  close() {
    this.panel.close()
  }
  shop(id: Shop, future: boolean) {
    this.show(id, future)
  }
  inventory(future: boolean) {
    this.show('bag', future)
  }
  private show(view: View, future: boolean) {
    this.view = view
    this.era = future ? 1 : 0
    this.confirming = null
    this.draw()
    if (!this.opened) this.panel.showModal()
  }
  reward(coins: number, shards: number) {
    this.coins += count(coins, 0)
    this.shards += count(shards, 0)
    this.save()
  }
  save() {
    try {
      localStorage.setItem(saveKey, JSON.stringify(this))
      this.storageWarning = false
    } catch {
      if (!this.storageWarning && !this.opened) this.message('本次旅程暂时无法保存')
      this.storageWarning = true
    }
  }
  override heal() {
    if (!super.heal()) return false
    this.save()
    return true
  }

  private icon(id: Mark) {
    return icon(this.era && id === 'fox' ? 'drone' : id)
  }
  private control(action: Link) {
    this.actions.set(action.id, action)
    return `<button type="button" data-trade="${action.id}" ${action.muted ? 'class="minor"' : ''} ${action.disabled ? 'disabled' : ''}>${action.content}</button>`
  }
  private row(mark: Mark, title: string, detail: string, links: Link[] = [], note = '') {
    return `<div class="market-row"><span class="market-mark">${this.icon(mark)}</span>
      <div class="market-summary"><b>${title}</b>${note ? `<small>${note}</small>` : ''}
      <div>${detail}</div></div>
      ${links.length ? `<div class="market-links">${links.map((a) => this.control(a)).join('')}</div>` : ''}</div>`
  }
  private item(id: Item) {
    const piece = this.gear[id],
      info = goods[id],
      name = info.name[this.era]
    if (!piece) {
      return this.row(id, name, stats(id, 1, !!this.era), [
        {
          id: 'buy-' + id,
          content: '购入 ' + amount(info.price),
          disabled: this.coins < info.price,
          run: () => (this.buy(id) ? name + '已装配' : ''),
        },
      ])
    }
    const { level, worn } = piece
    const toggle: Link = {
      id: 'toggle-' + id,
      content: worn ? '卸下' : '装配',
      muted: worn,
      run: () => {
        this.equip(id)
        return name + (piece.worn ? '已装配' : '已卸下')
      },
    }
    const title = name + (upgradeable(id) ? ' · ' + ['一阶', '二阶', '三阶'][level - 1] : '')
    const desc = stats(id, level, !!this.era)
    if (this.view === 'bag') return this.row(id, title, desc, [toggle], worn ? '已装配' : '')
    const options: Link[] = [
      toggle,
      {
        id: 'sell-' + id,
        content: '出售 ' + amount(salvage(id, level)),
        muted: true,
        run: () => {
          this.confirming = id
          return ''
        },
      },
    ]
    let result = this.row(id, title, desc, options, worn ? '已装配' : '已购入')
    if (upgradeable(id) && level < 3) {
      const { coins, shards } = upgradeCost(level)
      result +=
        `<div class="market-upgrade"><div>升至${level === 1 ? '二' : '三'}阶 · ${stats(id, level + 1, !!this.era)}</div>` +
        this.control({
          id: 'forge-' + id,
          content: '强化 ' + amount(coins) + icon('shard') + shards,
          disabled: this.coins < coins || this.shards < shards,
          run: () => (this.upgrade(id) ? name + '强化成功' + (worn ? '' : '，装配后生效') : ''),
        }) +
        '</div>'
    }
    return result
  }

  private goods() {
    const future = this.era
    const potion = future ? '修复针' : '金疮药'
    const remedy = `恢复 ${potency} 点气血`
    const job = this.current
    const requestTitle = job.title[future]
    if (this.view === 'bag') {
      const equipped = items.filter((id) => this.gear[id])
      const bag = this.row('potion', potion + ' × ' + this.potions, remedy, [
        {
          id: 'heal',
          content: this.hp === 100 ? '气血已满' : '使用',
          disabled: this.hp >= 100 || !this.potions,
          run: () => (super.heal() ? '已使用' + potion : ''),
        },
      ])
      const list = equipped.length
        ? equipped.map((id) => this.item(id)).join('')
        : '<div class="market-empty">去镇上添置装备，换界后仍可使用。</div>'
      return (
        bag +
        list +
        (this.accepted
          ? this.row(
              'job',
              requestTitle,
              this.shards >= job.cost
                ? '已集齐，回' + shopNames.inn[future] + '交付。'
                : '前往野外收集碎晶　' + this.shards + '/' + job.cost,
              [],
              '委托',
            )
          : '')
      )
    }
    if (this.view === 'supplies') {
      return (
        this.row('potion', potion + ' × ' + this.potions, remedy, [
          {
            id: 'sell-potion',
            content: '出售 ' + amount(price / 2),
            muted: true,
            disabled: !this.potions,
            run: () => (this.tradeSupply('sell') ? '已售出 1 份' + potion : ''),
          },
          {
            id: 'buy-potion',
            content: '购入 ' + amount(price),
            disabled: this.coins < price,
            run: () => (this.tradeSupply('buy') ? '已购入 1 份' + potion : ''),
          },
        ]) +
        this.row('shard', '碎晶 × ' + this.shards, '可用于强化或交付委托', [
          {
            id: 'sell-shard',
            content: '出售 ' + amount(10),
            disabled: !this.shards,
            muted: true,
            run: () => (this.tradeSupply('shard') ? '已售出 1 枚碎晶' : ''),
          },
        ])
      )
    }
    if (this.view === 'inn') {
      const action: Link = this.accepted
        ? {
            id: 'deliver',
            content: '交付 ' + icon('shard') + job.cost,
            disabled: this.shards < job.cost,
            run: () => {
              return this.deliver() ? `完成委托，获得 ${job.coins} 铜钱和 ${job.potions} 份${potion}` : ''
            },
          }
        : {
            id: 'accept',
            content: '接下委托',
            run: () => {
              this.accepted = true
              return '委托已记入行囊'
            },
          }
      return (
        this.row('inn', future ? '短租客房' : '住店歇脚', '恢复全部气血', [
          {
            id: 'rest',
            content: this.hp === 100 ? '气血已满' : '休息 ' + amount(restCost),
            disabled: this.hp >= 100 || this.coins < restCost,
            run: () => (this.rest() ? '休息过后，气血已满' : ''),
          },
        ]) +
        this.row(
          'job',
          requestTitle,
          job.story[future] +
            `<div class="market-payout">报酬　${job.coins} 铜钱　${potion} × ${job.potions}</div>`,
          [action],
          this.accepted ? '已接取' : '委托',
        )
      )
    }
    return items
      .filter((id) => goods[id].shop === this.view && (id !== 'boots' || future))
      .map((id) => this.item(id))
      .join('')
  }

  private confirmation(key: Item | 'reset') {
    const reset = key === 'reset'
    const title = reset ? '重置行囊与委托？' : '出售' + goods[key].name[this.era] + '？'
    const text = reset
      ? '气血、铜钱、碎晶、物品和委托将恢复初始值。主线与地图进度会保留。此操作无法撤销。'
      : `收回 ${salvage(key, this.gear[key]!.level)} 铜钱。两界的对应物品一并移除，强化材料不退还。`
    return (
      `<div class="market-confirm"><b>${title}</b><div>${text}</div><div class="market-links">` +
      this.control({
        id: 'cancel',
        content: '取消',
        muted: true,
        run: () => {
          this.confirming = null
          return ''
        },
      }) +
      this.control({
        id: 'confirm',
        content: reset ? '确认重置' : '确认出售',
        run: () => {
          this.confirming = null
          if (reset) {
            this.load({ ...new TradeLedger().toJSON(), experience: this.experience })
            return '行囊与委托已重置'
          }
          return this.sell(key) ? '已售出' + goods[key].name[this.era] : ''
        },
      }) +
      '</div></div>'
    )
  }

  private draw(feedback = '', focus = '') {
    const { panel, view, era } = this
    const top = panel.querySelector('.market-stock')?.scrollTop || 0
    this.actions.clear()
    const bag = view === 'bag'
    const intro = bag
      ? this.accepted
        ? '委托进行中 · ' + this.current.title[era]
        : '两界共用 · 已完成委托 ' + this.completed + ' 件'
      : stores[this.progress][view][era]
    const main = this.confirming ? this.confirmation(this.confirming) : this.goods()
    const hint = bag
      ? this.level === 7
        ? '两界同行 · 已满级'
        : '再击败 ' + (4 - (this.experience % 4)) + ' 名敌人升级 · 攻击 +1'
      : view === 'inn'
        ? '在野外和副本中收集碎晶'
        : view === 'supplies'
          ? '每次交易一件物品'
          : view === 'pet'
            ? '可在行囊管理同行伙伴'
            : '购入后自动装配 · 碎晶可强化'
    const note = this.storageWarning ? '当前浏览器无法保存进度' : feedback || hint
    panel.innerHTML = `<div class="market-head">
      <div class="market-emblem">${this.icon(badges[view])}</div>
      <h2 id="market-title">${titles[view][era]}</h2>
      <div class="market-money"><span title="铜钱">${icon('coin')}<span class="market-sr">铜钱</span>${this.coins}</span><span title="碎晶">${icon('shard')}<span class="market-sr">碎晶</span>${this.shards}</span></div>
      <button type="button" data-close aria-label="关闭" autofocus>${icon('x')}</button>
      </div>
      <div class="market-sub">${intro}</div>
      <div class="market-stats"><span>等级 <b>${this.level}</b></span><span>气血 <b>${Math.round(this.hp)} / 100</b></span><span>攻击 <b>+${this.attackBonus}</b></span><span>防御 <b>+${this.defense}</b></span></div>
      <div class="market-stock">${main}</div>
      <div class="market-note" role="status"><span>${note}</span>${
        bag && !this.confirming
          ? this.control({
              id: 'reset',
              content: '重置行囊与委托',
              muted: true,
              run: () => {
                this.confirming = 'reset'
                return ''
              },
            })
          : ''
      }</div>`
    panel.querySelector('.market-stock')!.scrollTop = top
    if (this.opened) {
      const next = panel.querySelector<HTMLButtonElement>(
        this.confirming ? '[data-trade=cancel]' : '[data-trade="' + focus + '"]:not(:disabled)',
      )
      ;(next || panel.querySelector<HTMLButtonElement>('[data-close]')!).focus({ preventScroll: true })
    }
  }
}
