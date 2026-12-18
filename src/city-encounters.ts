import { CityPistol } from './city-pistol.ts'
import { arena } from './city-map.ts'
import { Skirmish, type Court, type Kind, type Finisher } from './run-combat.ts'
import type { CityGame, Controls } from './city-game.ts'

type Ward = Court & { names: [string, string]; spot: number; waves: Kind[][] }
// rx/rz constrain monsters only. The player can run through or escape over any edge.
export const courts: Ward[] = [
  {
    x: 0,
    z: 0,
    h: arena.h,
    rx: 4.38,
    rz: 4.38,
    names: arena.names,
    spot: 3,
    waves: [['moth', 'beetle'], ['wisp', 'moth'], ['boss']],
  },
  {
    x: 0,
    z: -17,
    h: 0,
    rx: 4.55,
    rz: 6.95,
    names: ['北街', '北街'],
    spot: 20,
    waves: [
      ['moth', 'moth'],
      ['beetle', 'moth'],
    ],
  },
  {
    x: 39,
    z: 0,
    h: 0,
    rx: 7,
    rz: 7,
    names: ['东津桥', '东连桥'],
    spot: 21,
    waves: [
      ['wisp', 'moth'],
      ['beetle', 'wisp', 'moth'],
    ],
  },
  {
    x: -39,
    z: 0,
    h: 0,
    rx: 7,
    rz: 7,
    names: ['西津桥', '西连桥'],
    spot: 22,
    waves: [
      ['beetle', 'beetle'],
      ['moth', 'wisp', 'moth'],
    ],
  },
]
const finishers: Record<Finisher, [string, string]> = {
  dash: ['破风斩', '翻滚快射'],
  plunge: ['飞瀑斩', '轨道轰击'],
  relay: ['两界合击', '两界合击'],
  counter: ['闪身反击', '闪身反击'],
}
const slots = 3
function streetIndex(game: CityGame) {
  const { x, z } = game.player.position
  return courts.findIndex((c, i) =>
    i === 0 ? game.inRing : Math.abs(x - c.x) < c.rx + 0.9 && Math.abs(z - c.z) < c.rz + 0.9,
  )
}
export class CityEncounters {
  readonly pistol = new CityPistol()
  readonly fight = new Skirmish([], courts.length * slots)
  readonly cleared = new Set<number>()
  active = -1
  practice = false
  victory = false
  wins = 0
  combo = 0
  comboTime = 0
  special = ''
  private stages = courts.map(() => 0)
  private delay = courts.map(() => 0)
  private high = 0
  private pulseUsed = false
  cutLeft = 0
  cutSpent = false
  cutTech = false
  airCut(game: CityGame) {
    const p = game.player
    if (p.grounded || p.diving || this.cutSpent || p.dash >= 0 || this.fight.pose.hurt >= 0) return false
    this.cutSpent = true
    this.cutLeft = 0.38
    this.cutTech = game.tech
    game.cue('slash', p.position)
    const court = courts[streetIndex(game)]
    if (!court || !this.fight.sweep(court, p.position, game.tech)) return false
    // One lift per flight. Preserve horizontal velocity for the next landing.
    p.vy = Math.max(p.vy, 5.3)
    this.special = game.tech ? '旋刃脉冲' : '凌风斩'
    game.say(this.special, 'Tab 切界　·　J 下劈合击', 0.74)
    return true
  }
  get bossReady() {
    return (this.practice || this.cleared.size === courts.length - 1) && !this.victory
  }
  get wave() {
    return this.active === -1 ? 0 : this.stages[this.active] + 1
  }
  get remaining() {
    if (this.active < 0) return 0
    return this.fight.foes.reduce(
      (count, f) => count + Number(f.court === courts[this.active] && f.hp > 0),
      0,
    )
  }
  constructor() {
    courts.forEach((_, i) => this.deploy(i, true))
  }
  private deploy(i: number, idle = false) {
    const court = courts[i]
    const boss = i === 0 && this.bossReady
    const kinds: Kind[] = boss
      ? this.practice
        ? ['boss']
        : ['boss', 'moth', 'moth']
      : court.waves[this.stages[i]]
    const formation =
      kinds.length === 1
        ? [[0, 0]]
        : kinds.length === 2
          ? [
              [-1.65, 0.45],
              [1.65, -1.2],
            ]
          : [
              [0, -1.7],
              [-2.45, 1.1],
              [2.45, 1.1],
            ]
    for (let n = 0; n < slots; n++) {
      const [x, z] = formation[n] ?? [0, 0]
      this.fight.place(i * slots + n, court, kinds[n], x, z, this.stages[i] + 1, idle)
      const foe = this.fight.foes[i * slots + n]
      // A flanker in the second street wave, and the western boss guard.
      if (kinds[n] === 'moth' && (boss ? n === 1 : this.stages[i] === 1 && kinds.indexOf('moth') === n)) {
        foe.assassin = true
        foe.hp = foe.maxHp = 76
      }
    }
    if (boss) {
      this.pulseUsed = false
      const chief = this.fight.foes[0]
      chief.hp = chief.maxHp = 310
    }
    this.delay[i] = 0
  }
  private breakCombo() {
    this.combo = this.comboTime = 0
    this.special = ''
  }
  record(kind: string) {
    if (kind === 'hurt') this.breakCombo()
    if (kind === 'hit') {
      this.combo++
      this.comboTime = 2.1
      this.special = ''
    }
  }
  finish(game: CityGame, name: Finisher) {
    this.special = finishers[name][+game.tech]
    game.cue('finish-' + name, game.player.position)
    game.say(this.special, this.combo + ' 次命中', 0.94)
  }
  relocate(game: CityGame) {
    // Travel and a defeat clear transient inputs but keep defeated groups and the
    // health of survivors. This also preserves the player's route to the boss.
    if (this.practice && game.spot === courts[0].spot) {
      this.victory = false
      this.deploy(0, true)
    }
    this.breakCombo()
    this.fight.hp = 100
    this.fight.resetAction()
    this.pistol.reset()
    this.cutSpent = false
    this.cutLeft = 0
    this.high = game.player.position.y
    this.active = -1
  }
  private advance(i: number, game: CityGame, dt: number) {
    const court = courts[i]
    if (this.cleared.has(i) || (i === 0 && this.victory)) return
    if (this.delay[i] > 0) {
      this.delay[i] -= dt
      if (this.delay[i] <= 0) this.deploy(i)
      return
    }
    if (this.fight.foes.some((f) => f.court === court && f.visible)) return
    if (i === 0) {
      if (this.bossReady) {
        this.victory = true
        if (this.practice) {
          game.say('练习完成', 'R 再战首领', 3)
          return
        }
        this.wins++
        game.tours.balance += 2
        game.cue('gate', game.player.position)
        game.say('守城成功', '灯芯 +2　·　擂台按 F 再战', 3.5)
        return
      }
      game.round++
      this.stages[0] = game.round % court.waves.length
      this.delay[0] = 2.28
      if (this.active === i) game.say(this.stages[0] ? '过关' : '擂主已破', '稍后开启下一场', 1.4)
    } else if (this.stages[i] + 1 < court.waves.length) {
      this.stages[i]++
      this.delay[i] = 1.28
      if (this.active === i) game.say('援兵将至', court.names[+game.night] + ' · 第二波', 1.1)
    } else {
      this.cleared.add(i)
      game.tours.balance++
      game.cue('gate', game.player.position)
      if (this.bossReady) {
        this.stages[0] = 0
        this.deploy(0)
        game.say('三街已定', '灯芯 +1　·　返回中央擂台迎战首领', 3.2)
      } else
        game.say(court.names[+game.night] + ' · 肃清', '灯芯 +1　·　' + this.cleared.size + ' / 3 条街', 2)
    }
  }
  step(game: CityGame, dt: number, input: Controls, slam: boolean, steer?: number) {
    const p = game.player
    const { y } = p.position
    if (p.grounded) this.cutSpent = false
    this.cutLeft = p.grounded || p.diving || p.dash >= 0 ? 0 : Math.max(0, this.cutLeft - dt)
    this.active = streetIndex(game)
    if (this.victory && this.active === 0 && input.interact && !this.practice) {
      this.victory = false
      this.cleared.clear()
      this.stages.fill(0)
      game.round = 0
      courts.forEach((_, i) => this.deploy(i))
      this.breakCombo()
      game.say('三街再起', '前往北街、东津或西津', 1.6)
      return
    }
    this.comboTime = Math.max(0, this.comboTime - dt)
    if (!this.comboTime) this.breakCombo()
    this.high = Math.max(this.high, y)
    if (!game.tech) this.pistol.reset()
    const attack = game.skills.step(game, dt, input, steer, courts[this.active], slam)
    const action = game.skills.action
    this.fight.step(dt, {
      casting: action
        ? {
            heading: action.age <= action.contact ? action.heading : (steer ?? p.gait.angle),
            combo: action.kind === 'spin' ? 0 : action.kind === 'drop' ? 2 : 1,
          }
        : undefined,
      court: courts[this.active],
      position: p.position,
      angle: p.gait.angle,
      steer,
      pistol: game.tech ? this.pistol : undefined,
      roll: p.roll,
      attack,
      pursuit: game.pursuit,
      grounded: p.grounded,
      dash: p.dash,
      future: game.tech,
      slam,
      diving: p.diving,
      drop: this.high - y,
    })
    const chief = this.fight.foes[0]
    if (
      this.active === 0 &&
      this.bossReady &&
      !this.pulseUsed &&
      chief.hp > 0 &&
      chief.hp <= chief.maxHp * 0.5 &&
      !chief.launched &&
      chief.velocity.y === 0 &&
      (chief.phase !== 'hit' || chief.progress >= 0.42)
    ) {
      this.pulseUsed = true
      this.fight.surge(chief)
      game.say(
        '首领蓄力',
        game.skills.cooldown.spin === 0 ? '靠近按 L 打断，或跳过红圈' : '跳过红圈，或切界合击打断',
        1.12,
      )
    }
    if (p.grounded) this.high = y
    for (let i = 0; i < courts.length; i++) this.advance(i, game, dt)
  }
}
