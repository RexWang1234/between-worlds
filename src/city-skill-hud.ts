import type { CityGame } from './city-game'
import { skillDefs, type Skill } from './city-skills'
import './city-skill-hud.css'

// The silhouettes show the attack direction even at a small size.
const glyphs = {
  spin: [
    'M11 28C1 24 12 16 26 16C35 16 39 19 38 21C35 27 15 29 13 24C12 22 16 20 19 20 M17 31C30 34 44 25 41 19 M22 32Q28 26 23 10L18 15 M23 10L29 15 M21 37L25 34',
    'M12 19L7 22V26L18 30H30L41 26V22L36 19 M15 24L24 26L33 24 M24 21V10 M17 16L24 9L31 16 M13 32L21 35H27L35 32 M22 39H26',
  ],
  pierce: [
    'M9 36L23 20L38 10L28 25L9 36Z M9 36L38 10 M10 26L16 19 M20 35L28 30 M7 40L10 38 M30 13L33 10',
    'M8 36L19 25 M12 40L23 29 M20 23L28 15L39 9L33 20L25 28Z M17 31L32 16 M9 27L23 13 M21 39L35 25',
  ],
  drop: [
    'M24 6V14 M15 12Q24 16 33 12 M20 15L21 24L24 33L27 24L28 15 M11 20L16 27 M37 20L32 27 M8 29L19 33 M40 29L29 33 M14 37Q24 34 34 37',
    'M21 7V20H16L24 30L32 20H27V7 M13 11V17 M35 11V17 M14 25L8 29V32L20 37H28L40 32V29L34 25 M15 30L21 33H27L33 30',
  ],
}

function skillSlot(kind: Skill) {
  const spin = kind === 'spin'
  const [key, label] = { spin: ['L', '挑飞'], pierce: ['U', '贯穿'], drop: ['O', '砸地'] }[kind]
  const slot = document.createElement('div')
  slot.className = 'technique'
  slot.dataset.kind = kind
  slot.innerHTML = `
    <div class="technique-face">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle class="technique-track" cx="24" cy="24" r="22"/>
        <circle class="technique-ring" cx="24" cy="24" r="22" pathLength="100" stroke-dasharray="100" transform="rotate(-90 24 24)"/>
        <path class="technique-icon"/>
      </svg>
      <b></b><kbd>${key}</kbd>
    </div>
    <span><em></em><strong></strong></span>`
  const icon = slot.querySelector('path')!
  const ring = slot.querySelector('.technique-ring')!
  const clock = slot.querySelector('b')!
  const name = slot.querySelector('em')!
  const effect = slot.querySelector('strong')!
  const def = skillDefs[kind]
  let lastMode = '',
    lastState = '',
    lastProgress = -1,
    lastWorld = -1

  function update(game: CityGame, reduced: boolean) {
    const airborne = !game.player.grounded
    const cut = airborne && spin
    const delay = cut ? 0 : game.skills.cooldown[kind]
    const blocked =
      game.fight.pose.hurt >= 0 ||
      (airborne &&
        !(kind === 'drop' && game.pursuit) &&
        (!spin || game.street.cutSpent || game.player.diving || game.player.dash >= 0))
    const cast = game.skills.cast
    const windingUp = cast?.kind === kind && cast.age < cast.contact
    const state = delay > 0 ? 'charging' : blocked ? 'spent' : windingUp ? 'windup' : 'ready'
    const progress = delay > 0 ? Math.ceil((100 * delay) / def.cd) : blocked ? 100 : 0
    const tech = +game.tech
    const mode = tech + (cut ? 'cut' : 'ground')
    if (mode !== lastMode) {
      icon.setAttribute('d', glyphs[kind][tech])
      name.textContent = cut ? '空中' : def.names[tech]
      effect.textContent = cut ? '横斩' : label
      lastMode = mode
    }
    if (state !== lastState) {
      slot.dataset.state = state
      if (!reduced && lastState === 'charging' && state === 'ready' && !cut && lastWorld === game.serial) {
        icon.animate(
          [{ opacity: 0.5 }, { opacity: 1, transform: 'scale(1.22)' }, { transform: 'scale(1)' }],
          {
            duration: 290,
            easing: 'ease-out',
          },
        )
      }
      lastState = state
    }
    if (lastProgress !== progress) {
      ring.setAttribute('stroke-dashoffset', String(progress))
      lastProgress = progress
    }
    const time = delay > 0 ? (Math.ceil(10 * delay) / 10).toFixed(1) : ''
    if (clock.textContent !== time) clock.textContent = time
    lastWorld = game.serial
  }

  return { slot, update }
}

function createHud() {
  const root = document.createElement('aside')
  root.id = 'citySkills'
  root.setAttribute('aria-label', '战斗招式')
  const slots = [skillSlot('spin'), skillSlot('pierce'), skillSlot('drop')]
  root.append(...slots.map((entry) => entry.slot))
  document.body.insertBefore(root, document.getElementById('load'))
  return (game: CityGame, reduced: boolean, finisher: boolean) => {
    root.classList.toggle('mechanical', game.tech)
    root.classList.toggle('finisher', finisher)
    for (const entry of slots) entry.update(game, reduced)
  }
}

let update: ReturnType<typeof createHud> | undefined
export function skillHud(game: CityGame, reduced: boolean, finisher: boolean) {
  update ??= createHud()
  update(game, reduced, finisher)
}
