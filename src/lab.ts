import './lab.css'
import { DEFAULT_LAB, type LabSettings } from './locomotion'

const storageKey = 'between-worlds.gait.v1'
const motion = [
  ['walk', '行走速度', 2, 3.15],
  ['run', '奔跑速度', 3.6, 5.8],
  ['accel', '加速响应', 0.6, 1.5],
  ['turn', '转向响应', 0.6, 1.5],
  ['follow', '镜头跟随', 0.5, 1.6],
] as const
const posture = [
  ['capture', '动捕强度', 0, 1],
  ['stride', '步幅', 0.86, 1.1],
  ['lean', '身体前倾', 0.5, 1.45],
  ['arms', '手臂摆动', 0.4, 1.4],
  ['head', '头部起伏', 0, 1.5],
  ['cloth', '衣摆飘带', 0, 1.5],
] as const
const debug = [
  ['skeleton', '骨骼'],
  ['colliders', '碰撞体'],
  ['contacts', '脚底接触'],
] as const
const ranges = [...motion, ...posture]

function readPreset(): LabSettings | null {
  try {
    const values = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (!values || typeof values !== 'object') return null
    const result = { ...DEFAULT_LAB }
    for (const [key, , min, max] of ranges) {
      if (key === 'capture' && values[key] === undefined) continue
      if (!Number.isFinite(values[key]) || values[key] < min || values[key] > max) return null
      result[key] = values[key]
    }
    for (const [key] of debug) {
      if (typeof values[key] !== 'boolean') return null
      result[key] = values[key]
    }
    return result
  } catch {
    return null
  }
}

function slider([key, label, min, max]: (typeof ranges)[number]) {
  return `<div class="lab-range">
    <label for="lab-${key}">${label}</label>
    <input type="range" id="lab-${key}" min="${min}" max="${max}" step=".01">
    <output for="lab-${key}"></output>
  </div>`
}

export function createLab(settings: LabSettings, message: (text: string) => void) {
  const trigger = document.getElementById('labButton')!
  const panel = document.createElement('aside')
  panel.id = 'characterLab'
  panel.className = 'hero-lab'
  panel.hidden = true
  panel.setAttribute('aria-labelledby', 'lab-title')
  trigger.setAttribute('aria-controls', panel.id)
  trigger.setAttribute('aria-expanded', 'false')
  panel.innerHTML = `
    <div class="lab-head">
      <h2 id="lab-title">人物调试</h2><small>F2</small>
      <a class="study-link" target="_blank" rel="noopener" href="./study.html?compare&hip&rate=0.25">慢放对照 ↗</a>
      <button class="lab-close" aria-label="关闭人物调试">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
      </button>
    </div>
    <div class="lab-live">
      <span class="lab-state"></span>
      <span class="lab-speed"></span>
      <span class="lab-feet"><span>左</span><span>右</span></span>
    </div>
    <div class="lab-scroll">
      <details open>
        <summary>移动与镜头</summary>
        ${motion.map(slider).join('')}
      </details>
      <details open>
        <summary>动作表现</summary>
        ${posture.map(slider).join('')}
      </details>
      <div class="lab-debug" role="group" aria-label="辅助显示">
        ${debug.map(([k, name]) => `<label><input id="lab-${k}" type="checkbox">${name}</label>`).join('')}
      </div>
    </div>
    <div class="lab-buttons">
      <button data-reset>恢复默认</button><button data-load>读取预设</button><button data-save>保存预设</button>
    </div>`
  document.body.insertBefore(panel, document.getElementById('notice'))
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => panel.querySelector<T>(selector)!
  if (document.getElementById('courier-glb'))
    find<HTMLAnchorElement>('.study-link').href = 'Courier-Study.html?compare&hip&rate=0.25'
  const study = find<HTMLAnchorElement>('.study-link')
  const capture = find<HTMLInputElement>('#lab-capture')
  capture.title = '调整两位角色的走跑动捕混合比例'
  const load = find<HTMLButtonElement>('[data-load]')
  const stateText = find('.lab-state')
  const speedText = find('.lab-speed')
  const feet = panel.querySelectorAll<HTMLSpanElement>('.lab-feet span')

  const fields = ranges.map(([key, , min, max]) => {
    const el = find<HTMLInputElement>('#lab-' + key)
    const number = find<HTMLOutputElement>(`output[for="lab-${key}"]`)
    const unit = key === 'walk' || key === 'run' ? ' m/s' : '×'
    function syncField() {
      const value = settings[key]
      if (key === 'capture') {
        const url = new URL(study.href)
        url.searchParams.set('capture', String(value))
        study.href = url.href
      }
      el.valueAsNumber = value
      number.value = key === 'capture' ? Math.round(value * 100) + '%' : value.toFixed(2) + unit
      el.setAttribute('aria-valuetext', number.value)
      el.style.setProperty('--fill', ((value - min) / (max - min)) * 100 + '%')
    }
    el.oninput = () => {
      settings[key] = el.valueAsNumber
      syncField()
    }
    return syncField
  })
  const checks = debug.map(([key]) => {
    const el = find<HTMLInputElement>('#lab-' + key)
    el.onchange = () => (settings[key] = el.checked)
    return () => (el.checked = settings[key])
  })
  function sync() {
    for (const refresh of [...fields, ...checks]) refresh()
    load.disabled = !readPreset()
  }
  find('[data-reset]').onclick = () => {
    Object.assign(settings, DEFAULT_LAB)
    sync()
    message('已恢复默认动作')
  }
  find('[data-save]').onclick = () => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings))
      load.disabled = false
      message('动作预设已保存到本机')
    } catch {
      message('浏览器未允许保存')
    }
  }
  load.onclick = () => {
    const saved = readPreset()
    if (saved) Object.assign(settings, saved)
    sync()
    message(saved ? '已读取动作预设' : '预设已失效，请重新保存')
  }
  function close() {
    const returnFocus = panel.contains(document.activeElement)
    panel.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    if (returnFocus) trigger.focus({ preventScroll: true })
  }
  find('.lab-close').onclick = close
  return {
    sync,
    close,
    get open() {
      return !panel.hidden
    },
    toggle() {
      if (!panel.hidden) return close()
      sync()
      panel.hidden = false
      trigger.setAttribute('aria-expanded', 'true')
    },
    update(state: string, speed: number, future: boolean, left: boolean, right: boolean) {
      if (panel.hidden) return
      const name = (future ? '改造人' : '剑客') + ' · ' + state
      if (stateText.textContent !== name) stateText.textContent = name
      const velocity = speed.toFixed(2) + ' m/s'
      if (speedText.textContent !== velocity) speedText.textContent = velocity
      for (let i = 0; i < 2; i++) {
        const contact = i === 0 ? left : right
        const label = contact ? '着地' : '离地'
        if (feet[i].title === label) continue
        feet[i].classList.toggle('planted', contact)
        feet[i].title = label
      }
    },
  }
}
