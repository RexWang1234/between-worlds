import { Vector3 } from 'three/webgpu'
import { CitySkills, type Command } from './city-skills.ts'
import { CityTours } from './city-tours.ts'
import { points, sites } from './city-map.ts'
import { CityRunner } from './city-motion.ts'
import { CityCombo } from './city-combo.ts'
import { CityEncounters, courts } from './city-encounters.ts'
export { courts }

export const trickCount = 25
export type Controls = {
  x: number
  z: number
  turn: number
  run: boolean
  jump: boolean
  dash: boolean
  press: boolean
  swap: boolean
  interact?: boolean
  attack: boolean
  sequence?: Command[]
  drop?: boolean
  pierce?: boolean
  airCut?: boolean
  skill: boolean
}
export const neutral = (): Controls => ({
  x: 0,
  z: 0,
  turn: 0,
  run: false,
  jump: false,
  dash: false,
  press: false,
  swap: false,
  attack: false,
  drop: false,
  pierce: false,
  airCut: false,
  skill: false,
})
export type Lens = 'A' | 'B' | 'C'
const up = new Vector3(0, 1, 0)
export class CityGame {
  player = new CityRunner(sites)
  street = new CityEncounters()
  combo = new CityCombo()
  skills = new CitySkills()
  fight = this.street.fight
  tours = new CityTours()
  lens: Lens = 'B'
  viewAngle = 0
  night = false
  tech = false
  spot = 0
  zoom = 1
  places = new Set<number>()
  tricks = new Set<string>()
  best = 0
  peak = false
  round = 0
  time = 0
  actionTime = 0
  reduced = false
  finishAge = 1
  readonly finishAt = new Vector3()
  finishTech = false
  pursuit = false
  airHits = 0
  private jumpQueued = false
  flash = 0
  message = ''
  subtitle = ''
  lifetime = 0
  serial = 0
  shake = 0
  protectedTunnel = false
  private slam = false
  private lastX = 0
  private lastZ = 0
  private direction = new Vector3()
  private cooldown = 0
  cue: (kind: string, at: Vector3) => void = () => {}
  constructor() {
    this.player.onEvent = (kind, site) => {
      // A roll cancels earlier inputs. Commands tapped during it can still chain on exit.
      if (kind === 'dash') this.skills.cancel()
      if (kind === 'slam') this.slam = true
      this.cue(kind, this.player.position)
      if (kind === 'spring' || kind === 'airSwap') {
        const name = kind === 'airSwap' ? '空中切界' : this.tech ? '脉冲起飞' : '踏鼓腾空'
        this.trick(name)
        this.combo.trick(kind, name)
      }
      if (kind === 'land' || kind === 'slam') {
        this.combo.land(site, this.tech)
        this.tours.visit(this, site)
      }
    }
    this.player.onTrick = (name, move) => {
      this.trick(name)
      if (move) this.combo.trick(move, name)
      if (move === 'lantern') this.cue('spring', this.player.position)
    }
    this.fight.onChiefDefeated = (at) => {
      if (!this.street.bossReady || this.street.active !== 0) return
      this.finishAt.copy(at)
      this.finishTech = this.tech
      this.finishAge = 0
    }
    this.fight.onBasic = (air, future, combo) => {
      if (this.pursuit && air) {
        const second = ++this.airHits > 1
        // A third tap may have been buffered during the second swing.
        if (second) this.fight.clearQueuedAttack()
        const title = future ? (second ? '双脉冲' : '升空点射') : second ? '折月' : '逐风'
        this.combo.blow(second ? 'follow' : 'ascend', title)
        this.street.special = title
        // Just enough lift to finish one pair of attacks. No extra jump or dash.
        if (this.airHits <= 2) this.player.vy = Math.max(this.player.vy, second ? 2.6 : 3.1)
        this.say(title, this.skills.cooldown.drop <= 0 ? 'O 凌空重砸' : '空格闪避　·　L 横斩', 0.46)
        return
      }
      const title = air
        ? future
          ? '浮空点射'
          : '浮空追斩'
        : future
          ? '脉冲射击'
          : ['横斩', '回锋', '破势'][combo]
      this.combo.blow(air ? 'juggle' : 'basic', title)
      if (air) {
        this.street.special = title
        this.say(
          title,
          this.skills.cooldown.drop <= 0
            ? 'O 重砸'
            : this.skills.cooldown.pierce <= 0
              ? '接 U 贯穿'
              : '命中 × ' + this.street.combo,
          0.48,
        )
      }
    }
    this.fight.onFinisher = (name) => {
      this.street.finish(this, name)
      this.combo.blow(name, this.street.special)
    }
    this.fight.onEvent = (kind, p) => {
      this.cue(kind, p)
      this.street.record(kind)
      this.combo.contact(kind)
      if (kind === 'kill') this.player.cooldown = 0
      if (['hit', 'launch', 'kill', 'slamHit', 'hurt', 'clash'].includes(kind))
        this.shake = kind === 'hit' ? 0.035 : 0.081
      if (kind === 'dodge' || kind === 'clash' || kind === 'relay' || kind === 'kill')
        this.say(
          { dodge: '擦身', clash: '连撞', relay: '合击', kill: '击破' }[kind],
          courts[this.street.active]?.names[+this.night] ?? this.district,
          0.85,
        )
    }
    this.travel(0)
  }
  get directionYaw() {
    return this.lens === 'C' ? this.viewAngle : 0
  }
  get yaw() {
    return this.lens === 'A' ? Math.PI / 10 : this.lens === 'B' ? 0.18 : this.directionYaw
  }
  get inRing() {
    const p = this.player.position
    return Math.max(Math.abs(p.x), Math.abs(p.z)) < 5.12
  }
  get district() {
    const { x, z } = this.player.position
    if (z > 28 && z < 44 && Math.abs(x) < 3) return '两界隧道'
    if (this.street.active > 0) return courts[this.street.active].names[+this.night]
    const current = this.player.surface
    if (current) return current.names[+this.night]
    const n = +this.night
    if (z < -30)
      return (x < -21 ? ['青篁竹海', '机械森林'] : x > 33 ? ['飞瀑谷', '水冷峡谷'] : ['栖云谷', '总部园区'])[
        n
      ]
    if (z > 30 && Math.abs(x) < 30) return ['云上渡', '空港'][n]
    if (x < -30) return (z > 9 && z < 16 ? ['听潮水巷', '磁浮水道'] : ['听潮港', '磁浮港'])[n]
    if (x > 30) return (z > 15 ? ['青铜遗迹', '反应堆废墟'] : ['烽火关', '中继区'])[n]
    const names =
      z >= 10 && z <= 15
        ? ['碧波渠', '冷却渠']
        : z >= 15
          ? ['南市', '南岸集市']
          : x < -5
            ? ['西市', '西区夜市']
            : x > 5
              ? ['东坊', '东区工坊']
              : z < -14
                ? ['北门', '北闸']
                : ['长安街', '霓安大道']
    return names[+this.night]
  }
  say(title: string, detail = '', duration = 1.4) {
    this.message = title
    this.subtitle = detail
    this.lifetime = duration
  }
  private trick(name: string) {
    const first = !this.tricks.has(name)
    this.tricks.add(name)
    if (first && this.tricks.size === trickCount) {
      this.say('两界通行', '全部身法已发现', 3)
      this.cue('gate', this.player.position)
      return
    }
    if (this.lifetime <= 0.58 || (first && this.lifetime < 1.6))
      this.say(name, first ? '新招式  ·  ' + (this.tech ? '岑七' : '陆舟') : this.district, 0.98)
  }
  travel(index: number) {
    const point = points[index] || points[0]
    this.spot = points.indexOf(point)
    this.finishAge = 1
    this.pursuit = this.jumpQueued = false
    this.airHits = 0
    this.skills.reset()
    this.tours.relocate()
    this.viewAngle = point.heading
    this.player.reset(point.x, point.z, this.tech)
    this.combo.relocate(this.player.surface)
    this.player.gait.reset(Math.PI + this.viewAngle)
    this.places.clear()
    this.peak = false
    this.protectedTunnel = false
    this.lifetime = this.flash = this.shake = this.cooldown = 0
    this.street.relocate(this)
    this.tours.visit(this, this.player.surface)
    this.lifetime = 0
    this.serial++
  }
  private switch(tunnel: boolean) {
    this.skills.cancel()
    this.night = !this.night
    if (!tunnel) this.tech = !this.tech
    this.flash = 1
    this.cue('shift', this.player.position)
    this.say(
      this.tech ? '岑七' : '陆舟',
      (this.night ? '下城 · 霓安' : '上城 · 长安') + (tunnel ? '  /  穿越隧道' : ''),
      1.25,
    )
  }
  get canPursue() {
    const p = this.player,
      court = courts[this.street.active],
      f = this.fight
    return (
      !!court &&
      p.grounded &&
      p.dash < 0 &&
      f.pose.hurt < 0 &&
      f.foes.some(
        (foe) =>
          foe.hp > 0 &&
          foe.court === court &&
          foe.velocity.y !== 0 &&
          (foe.position.y > court.h + 0.12 || foe.velocity.y > 4) &&
          Math.hypot(foe.position.x - p.position.x, foe.position.z - p.position.z) < 3.85,
      )
    )
  }
  get vaultTarget() {
    const p = this.player
    return p.canVault ? this.fight.vaultTarget(p.position, courts[this.street.active]) : undefined
  }
  step(dt: number, input: Controls) {
    const p = this.player,
      f = this.fight
    if (this.finishAge < 1) {
      this.finishAge += dt
      if (!this.reduced && this.finishAge < 0.45) {
        const ease = Math.min(1, Math.max(0, (this.finishAge - 0.15) / 0.3))
        dt *= 0.31 + 0.69 * ease * ease * (3 - 2 * ease)
      }
    }
    this.time += dt
    this.lifetime = Math.max(0, this.lifetime - dt)
    this.flash = Math.max(0, this.flash - dt * 2.25)
    this.shake *= Math.exp(-25 * dt)
    if (this.cooldown > 0) {
      this.cooldown -= dt
      if (this.cooldown <= 0) this.travel(courts[this.street.active]?.spot ?? this.spot)
      return
    }
    if (input.swap) this.switch(false)
    const interrupt =
      input.interact ||
      input.jump ||
      input.dash ||
      input.press ||
      input.swap ||
      input.airCut ||
      input.pierce ||
      input.drop
    // A new direction cancels the last few frames of contact pause as well.
    // Compare in screen space so the chase camera's own drift can't break hit-stop.
    const turning =
      f.facing !== undefined &&
      (input.x !== 0 || input.z !== 0) &&
      (input.x !== this.lastX || input.z !== this.lastZ)
    this.lastX = input.x
    this.lastZ = input.z
    if (f.freeze > 0 && !interrupt && !turning) {
      f.freeze -= dt
      return
    }
    f.freeze = 0
    this.actionTime += dt
    this.combo.tick(dt)
    if (this.lens === 'C')
      this.viewAngle +=
        dt * (input.turn * 2.18 - (input.z < 0 && p.grounded && !p.grinding ? input.x * 1.24 : 0))
    this.direction.set(input.x, 0, input.z).clampLength(0, 1).applyAxisAngle(up, this.directionYaw)
    const steer =
      this.direction.lengthSq() > 0.01 ? Math.atan2(this.direction.x, this.direction.z) : undefined
    this.slam = false
    const previousX = p.position.x,
      previousZ = p.position.z
    const skill = this.skills.action
    const court = courts[this.street.active]
    // Accept K during the launcher's wind-up but don't sacrifice the L contact.
    const winding = skill?.kind === 'spin' && skill.age < skill.contact
    if (!p.grounded || input.dash || input.swap || f.pose.hurt >= 0) this.jumpQueued = false
    else if (input.jump && court && winding) this.jumpQueued = true
    const jump = (input.jump || this.jumpQueued) && !(winding && this.jumpQueued)
    if (jump) this.jumpQueued = false
    if (jump && p.grounded && court && p.dash < 0 && !input.dash && f.pose.hurt < 0) {
      this.pursuit = this.canPursue
      if (this.pursuit) {
        this.airHits = 0
        this.skills.cancel()
        this.say(this.tech ? '喷射追击' : '踏风追击', '按住 J 连击　·　O 重砸', 0.53)
      }
    } else if (input.airCut || input.dash || jump || !court || f.pose.hurt >= 0) this.pursuit = false
    const enemy = jump && !input.dash && !input.press ? this.vaultTarget : undefined
    if (enemy) {
      p.vault(this.tech)
      f.kickOff(enemy)
      this.street.special = this.tech ? '反冲跃' : '踏敌'
      this.combo.blow('vault', this.street.special)
      this.say(this.street.special, '按 J 追击　·　冲刺已刷新', 0.78)
    }
    const aiming =
      (this.tech && this.street.pistol.aiming) ||
      (skill && skill.kind !== 'spin' && skill.age < skill.contact)
    p.step(dt, {
      direction: this.direction,
      run: input.run,
      skill: input.skill,
      jump: jump && !enemy,
      dash: input.dash,
      dive: input.press && !p.grounded && !this.pursuit,
      future: this.tech,
      facing:
        (p.grounded || this.pursuit) &&
        (input.attack || input.press || input.pierce || input.drop || input.airCut || f.facing !== undefined)
          ? aiming && !turning
            ? f.facing
            : (steer ?? f.facing)
          : undefined,
    })
    if (p.grounded || p.dash >= 0 || p.diving) this.pursuit = false
    this.combo.motion(p, this.tech, Math.hypot(p.position.x - previousX, p.position.z - previousZ))
    if (p.grounded) {
      if (!p.surface || ['arena', 'bridge'].includes(p.surface.kind)) {
        this.places.clear()
        this.peak = false
        this.tours.run = -1
      } else this.tours.visit(this, p.surface)
    }
    this.tours.advance(this, dt, !!input.interact)
    if (p.position.z < 30 || p.position.z > 44) this.protectedTunnel = false
    const gateZ = 40.64
    if (
      Math.abs(p.position.x) <= 2.6 &&
      (p.position.z - gateZ) * (previousZ - gateZ) <= 0 &&
      previousZ !== p.position.z &&
      !this.protectedTunnel
    ) {
      this.protectedTunnel = true
      this.switch(true)
      if (previousZ < gateZ) p.turnAround()
      p.position.z = 39.6
      this.viewAngle = 0
      this.serial++
    }
    if (input.airCut && this.street.airCut(this)) this.combo.blow('airCut', this.street.special)
    this.street.step(this, dt, input, this.slam, steer)
    if (f.pose.hurt >= 0 || f.hp <= 0) this.skills.cancel()
    this.combo.resolve()
    if (this.finishAge === 0) {
      this.say(this.finishTech ? '终结 · 星陨' : '终结 · 云开', '首领击破', 0.7)
      this.cue('finish-chief', this.finishAt)
    }
    if (f.hp <= 0) {
      this.cooldown = 1.25
      this.say('重整旗鼓', '稍后返回附近的安全处', 1.25)
    }
  }
}
