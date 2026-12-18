import { Ray, Vector3 } from 'three/webgpu'
import { clearPath } from './city-pistol.ts'
import type { CityGame, Controls } from './city-game.ts'
import type { Court, Skirmish } from './run-combat.ts'

export const skillDefs = {
  spin: {
    names: ['回风', '震波'],
    cd: 2.4,
    range: 3.35,
    width: 3.35,
    contact: 0.14,
    recovery: 0.4,
    duration: 0.53,
  },
  drop: {
    names: ['落星', '天罚'],
    cd: 4.2,
    range: 6.4,
    width: 1.85,
    contact: 0.18,
    recovery: 0.43,
    duration: 0.59,
  },
  pierce: {
    names: ['破空', '磁轨'],
    cd: 3.2,
    range: 8.6,
    width: 0.91,
    contact: 0.2,
    recovery: 0.43,
    duration: 0.57,
  },
} as const
export type Skill = keyof typeof skillDefs
export type Command = Skill | 'basic'
export type SkillCast = {
  kind: Skill
  tech: boolean
  age: number
  contact: number
  duration: number
  origin: Vector3
  heading: number
  range: number
  width: number
  hit: boolean
  lift: number
}
type Enemy = Skirmish['foes'][number]
const { sin, cos, abs, hypot, atan2, max } = Math

export class CitySkills {
  cast: SkillCast | null = null
  readonly cooldown = { spin: 0, pierce: 0, drop: 0 }
  private readonly ray = new Ray()
  private queue: Command[] = []
  private released = false
  private intent?: number
  private wait = 0
  private pivot = 0
  get action() {
    const c = this.cast
    return !this.released && c && c.age < skillDefs[c.kind].recovery ? c : null
  }
  reset() {
    this.cancel()
    this.cooldown.drop = this.cooldown.pierce = this.cooldown.spin = 0
  }
  cancel() {
    this.cast = null
    this.queue.length = 0
    this.intent = undefined
    this.wait = this.pivot = 0
  }
  private eligible(c: SkillCast, enemy: Enemy, court: Court) {
    if (enemy.court !== court || !enemy.hp || enemy.phase === 'spawn') return false
    const dx = enemy.position.x - c.origin.x,
      dz = enemy.position.z - c.origin.z
    const height = enemy.position.y - c.origin.y
    if (height > 1.7 || height < -1.35) return false
    const d = hypot(dx, dz)
    if (d > skillDefs[c.kind].range + (c.kind === 'drop' ? c.width : 0)) return false
    this.ray.origin.copy(c.origin).y += 1.18
    this.ray.direction.set(dx, height, dz).normalize()
    const dist = hypot(d, height)
    return clearPath(this.ray, dist) >= dist - 0.01
  }
  private aim(c: SkillCast, game: CityGame, court: Court | undefined) {
    c.origin.copy(game.player.position)
    if (c.kind === 'drop' && court && game.pursuit) c.origin.y = court.h
    const forward = this.intent ?? game.player.gait.angle
    c.heading = forward
    if (c.kind === 'spin') return
    // Restrict aim assist to a small cone on manual input. On release, a
    // nearby airborne target is a natural continuation of the launcher.
    const drop = c.kind === 'drop'
    let best = Infinity,
      distanceToTarget = 3.15
    c.lift = 0
    if (court)
      for (const f of game.fight.foes) {
        if (!this.eligible(c, f, court)) continue
        const x = f.position.x - c.origin.x,
          z = f.position.z - c.origin.z
        const yaw = atan2(x, z)
        const delta = abs(atan2(sin(yaw - forward), cos(yaw - forward)))
        const high = f.velocity.y !== 0 && f.position.y > c.origin.y + 0.1
        if (this.intent !== undefined && delta > (high ? 0.88 : 0.44)) continue
        const distance = hypot(x, z)
        if (distance > skillDefs[c.kind].range) continue
        const score =
          distance +
          delta * (this.intent !== undefined ? 4 : 0.88) -
          (high ? (drop ? 9 : 2) : 0) -
          (high && f.kind === 'boss' ? 3 : 0)
        if (score < best) {
          best = score
          distanceToTarget = distance
          c.heading = yaw
          // Follow the rising target with the muzzle and the upper edge of
          // the sword wave. Keep the ground projection unchanged.
          c.lift = high
            ? Math.min(0.44, atan2(f.position.y - c.origin.y - (c.tech ? 0.46 : 0.08), max(1, distance)))
            : 0
          c.lift = max(0, c.lift)
        }
      }
    this.ray.origin.copy(c.origin).y += 1.18
    this.ray.direction.set(sin(c.heading), 0, cos(c.heading))
    c.range = clearPath(this.ray, drop ? distanceToTarget : skillDefs.pierce.range)
  }

  private release(c: SkillCast, game: CityGame, court: Court | undefined) {
    this.cooldown[c.kind] = skillDefs[c.kind].cd
    game.cue(c.kind, c.origin)
    if (!court) return
    const dx = sin(c.heading),
      dz = cos(c.heading)
    const targets = game.fight.foes.filter((f) => {
      if (!this.eligible(c, f, court)) return false
      if (c.kind === 'spin') return true
      const x = f.position.x - c.origin.x,
        z = f.position.z - c.origin.z
      if (c.kind === 'drop') return hypot(x - dx * c.range, z - dz * c.range) <= c.width
      const along = x * dx + z * dz
      return along >= 0 && along <= c.range && abs(x * dz - z * dx) <= c.width
    })
    if (!targets.length) return
    c.hit = true
    const { relay, airborne } = game.fight.skillHit(c, targets)
    const name = skillDefs[c.kind].names[+c.tech]
    const title = relay ? '两界合击' : airborne ? (c.kind === 'drop' ? '凌空重砸' : '凌空追击') : name
    game.street.special = title
    game.combo.blow(c.kind === 'spin' ? 'launcher' : c.kind, title)
    const note =
      c.kind === 'spin' && this.cooldown.drop === 0
        ? 'K 跃起追击　·　O 重砸'
        : targets.length > 1
          ? '一击命中 ' + targets.length + ' 名敌人'
          : '命中 × ' + game.street.combo
    game.say(title, note, 0.83)
    game.shake = c.kind === 'spin' ? 0.069 : c.kind === 'drop' ? 0.15 : airborne || relay ? 0.112 : 0.088
  }

  private enqueue(command: Command) {
    if (this.queue.length >= 4) return
    if (command === 'basic') {
      if (this.queue.at(-1) === 'basic') return
    } else if (this.cooldown[command] > 0.1 || this.queue.includes(command) || this.cast?.kind === command)
      return
    this.queue.push(command)
    this.wait = 0.5
  }

  // Queue taps in order, including an explicit J between two skills. Held J
  // fills open gaps but cannot steal a frame from a requested skill.
  step(
    game: CityGame,
    dt: number,
    input: Controls,
    steer: number | undefined,
    court: Court | undefined,
    slam: boolean,
  ) {
    const p = game.player,
      f = game.fight
    const basic = input.attack || input.press
    for (const key of ['spin', 'pierce', 'drop'] as const)
      this.cooldown[key] = max(0, this.cooldown[key] - dt)
    this.wait = max(0, this.wait - dt)
    if (!this.wait) this.queue.length = 0
    if ((!p.grounded && !game.pursuit) || slam || f.pose.hurt >= 0) {
      this.cancel()
      return basic
    }
    if (this.cast && this.cast.tech !== game.tech) this.cancel()
    if (game.pursuit) {
      if (input.press && game.airHits < 2) this.enqueue('basic')
      if (input.drop) this.enqueue('drop')
    } else if (input.sequence?.length) {
      for (const cmd of input.sequence) this.enqueue(cmd)
    } else {
      if (input.press) this.enqueue('basic')
      if (input.airCut) this.enqueue('spin')
      if (input.pierce) this.enqueue('pierce')
      if (input.drop) this.enqueue('drop')
    }
    if (p.dash >= 0 || p.roll >= 0) {
      // Existing roll and dash logic already buffer a normal attack.
      if (this.queue[0] === 'basic') this.queue.shift()
      return basic
    }
    let c = this.cast
    const next = this.queue[0]
    const ready = !this.action || !c || c.age >= c.contact + (c.hit ? 0.085 : 0.145)
    const canStart = ready && f.canLinkSkill(game.tech ? game.street.pistol : undefined)
    let fire = false
    if (canStart && next && next !== 'basic' && this.cooldown[next] === 0) {
      const kind = next,
        def = skillDefs[kind]
      this.queue.shift()
      this.wait = 0.5
      this.intent = steer
      this.pivot = 0
      this.released = false
      c = this.cast = {
        kind,
        tech: game.tech,
        age: 0,
        contact: def.contact,
        duration: def.duration,
        origin: p.position.clone(),
        heading: p.gait.angle,
        range: def.range,
        width: def.width,
        hit: false,
        lift: 0,
      }
      game.cue('charge', p.position)
    } else if (ready && (next === 'basic' || (!next && input.attack))) {
      if (next === 'basic') {
        this.queue.shift()
        this.wait = 0.5
      }
      fire = !game.pursuit || game.airHits < 2
      if (fire && this.action) this.released = true
    }
    if (!c) return fire
    const before = c.age
    c.age += dt
    if (before < c.contact) {
      if (steer !== undefined) this.intent = steer
      this.aim(c, game, court)
      if (c.age >= c.contact) {
        // Hold the last anticipation key briefly on a late direction reversal.
        if (c.kind !== 'spin' && cos(c.heading - p.gait.angle) < 0.9 && this.pivot < 0.075) {
          c.age = c.contact - 0.001
          this.pivot += dt
          return false
        }
        c.age = c.contact
        this.release(c, game, court)
      }
    }
    if (c.age >= c.duration) this.cast = null
    return fire
  }
}
