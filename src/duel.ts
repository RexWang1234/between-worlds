import { Combat, dashCooldown, foeNames } from './combat.ts'
import './duel.css'

const waves = ['壹', '贰', '叁', '肆', '伍']
const titles = { trial: '桥上试炼', wild: '野外交锋', dungeon: '秘境挑战' }

function hint(fight: Combat) {
  const e = fight.enemy
  if (fight.impact.kind === 'evade' && fight.impact.age < 0.6) return '闪避成功'
  if (e.phase === 'windup') {
    if (e.halfAngle === Math.PI) return '环形冲击 · 退到圈外'
    if (e.kind === 'wisp') return '瞄准中 · 向两侧闪避'
    if (e.kind === 'beetle') return '重钳横扫 · 绕到背后'
    return '闪开红色区域'
  }
  if (e.phase === 'recover' && e.kind !== 'lantern') return '露出破绽 · 反击'
  if (e.phase !== 'spawn' && e.phase !== 'chase') return ''
  if (e.kind === 'boss') return '留意环形冲击'
  if (e.kind === 'wisp') return '近身出剑 · 小心远射'
  return e.wave === 1 ? '靠近后长按出剑 · 连击三式' : '命中后切换两界 · 追击增伤'
}

export function trialHUD(fight: Combat) {
  const byId = (id: string) => document.getElementById(id)!
  const duel = byId('duel'),
    bars = byId('bars'),
    verdict = byId('verdict')
  const dodge = byId('dodge')
  function write(id: string, value: string) {
    const el = byId(id)
    if (el.textContent !== value) el.textContent = value
  }
  return (future: boolean) => {
    if (fight.cooldown) {
      dodge.dataset.charging = ''
      dodge.style.setProperty('--charge', String(1 - fight.cooldown / dashCooldown))
    } else if (dodge.hasAttribute('data-charging')) delete dodge.dataset.charging
    const exploring = fight.state === 'explore'
    const result = !fight.active && !exploring
    const trial = fight.mode === 'trial'
    if (trial) write('trialLabel', exploring ? '试炼' : result ? '再战' : '退出')
    duel.hidden = exploring
    if (exploring) return
    if (duel.dataset.mode !== fight.mode) {
      duel.dataset.mode = fight.mode
      duel.setAttribute('aria-label', titles[fight.mode])
    }
    const level = fight.state === 'level'
    bars.hidden = result || level
    verdict.hidden = !bars.hidden
    const e = fight.enemy
    const count = waves[fight.level - 1] ?? String(fight.level)
    if (bars.hidden) {
      if (trial) {
        write('result', level ? '升至二阶' : fight.state === 'won' ? '试炼完成' : '惜败')
        write('detail', level ? '攻击提升 25% · 气血最多回复 30 点' : '选择「再战」重试 · 移动返回漫游')
      } else {
        write(
          'result',
          level
            ? '第' + count + '阵'
            : fight.state === 'lost'
              ? '惜败'
              : fight.mode === 'dungeon'
                ? '秘境已破'
                : '战斗胜利',
        )
        write(
          'detail',
          level ? (fight.mode === 'dungeon' && fight.level === 3 ? '首领即将现身' : '下一波即将抵达') : '',
        )
      }
      write('instruction', '')
      return
    }
    write('hp', String(fight.hp))
    write('enemyHP', String(fight.enemyHP))
    write('playerName', (future ? '岑七' : '陆舟') + (trial ? (fight.level === 2 ? ' · 二阶' : ' · 一阶') : ''))
    write('wave', count)
    write('enemyName', foeNames[e.kind][Number(future)])
    byId('life').style.transform = 'scaleX(' + fight.hp / 100 + ')'
    byId('foeLife').style.transform = 'scaleX(' + fight.enemyHP / fight.enemyMax + ')'
    write('relay', fight.relay > 0 ? '两界合击  +50%' : '')
    write('instruction', hint(fight))
    duel.classList.toggle('charging', e.phase === 'windup')
    duel.classList.toggle('boss', e.kind === 'boss')
  }
}
