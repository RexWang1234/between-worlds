import { Journey, stories, sealAreas, type Story } from './journey'
import { nameOf } from './world'
import './chronicle.css'

const order = Object.keys(stories) as Story[]
const wave = '<path d="M9 67q12-3 27 0t26 0 29-1M21 73q7-2 20 0m12 2q8-3 23-1m-41 6q14 3 28 0"/>'
const lotus =
  '<path class="ch-wash" d="M50 64Q23 62 15 39q15 0 20 5l-4-14 13 7 6-16q8 10 9 17l11-9-3 16q12-7 17-6-9 24-34 25Z"/><path d="M50 64Q33 46 50 21q17 22 0 43Zm0 0Q40 45 17 40m66 0Q60 47 50 64m-5-3Q30 52 31 32m39 0Q69 54 54 60"/>'
const light =
  '<path class="ch-gold" d="M51 64C29 53 57 37 48 21c12 6 5 15 12 19 5-2 5-6 4-9 12 21-1 31-13 33Z"/><path class="ch-cut" d="M51 64q-4-8 4-17 5 8-4 17Z"/>'

function illustration(id: Story) {
  switch (id) {
    case 'start':
      return (
        '<circle cx="64" cy="27" r="9" class="ch-gold"/><path class="ch-wash" d="M7 60q43-36 86 0l-18 5q-25-32-50 0z"/><path d="M8 51q42-36 84 0M11 45v13m12-22v15m13-20v16m14-18v15m14-13v16m13-11v15m12-6v13"/><path d="M25 83V68h10v20m5 0V68h4v17m18 0V68h8v14" opacity=".55"/>' +
        wave
      )
    case 'letter':
      return '<g transform="rotate(-9 50 50)"><path class="ch-wash" d="M17 35h66v39H17Z"/><path d="m17 36 33 21 33-21M17 74l25-22m41 22L59 52M26 28h38m-28-6h16"/><circle cx="50" cy="56" r="7" class="ch-gold"/><path class="ch-cut" d="m50 51-3 5 3 4 3-4Z"/></g>'
    case 'lamp':
      return '<path d="M50 8v13m-12 6V21h24v6m-24 36v5h24v-5M50 69v14m-4-9-1 10m9-10 1 10"/><path class="ch-wash" d="M38 27h24q24 14 0 36H38q-24-18 0-36Z"/><path d="M43 27q-14 14 0 36m14-36q14 14 0 36M28 37h44m-44 17h44"/><path class="ch-gold" d="m50 32-8 13 8 13 8-13Z"/>'
    case 'wheel':
      return (
        '<circle class="ch-wash" cx="49" cy="45" r="28"/><circle cx="49" cy="45" r="24"/>' +
        Array.from({ length: 10 }, (_, i) => `<path d="M49 45V11h6v7" transform="rotate(${i * 36} 49 45)"/>`).join(
          '',
        ) +
        '<circle cx="49" cy="45" r="6" class="ch-gold"/>' +
        wave
      )
    case 'power':
      return (
        '<path d="M18 52V34h10v14m5-8V24h11V9m15 10v25m8-6v-9h8v17m8 2V33"/><path class="ch-wash" d="m13 53 13 10h45l14-15q-42 10-72 5Zm19-1V42h30l8 9"/><path class="ch-gold" d="M48 16 36 35h11l-2 11 15-21H49Z"/>' +
        wave
      )
    case 'marsh':
      return lotus + wave
    case 'mine':
      return '<path class="ch-wash" d="M22 74 12 45l13-6 12 11-4-24 15-14 14 13-3 18 13-12 12 6-8 33-31 8Z"/><path d="m33 26 14 2 15-3M48 12l-1 16-2 50-8-28m22-7-7 29 24-33m-13 5 13-5-4-8M13 45l10 2 11 24-9-32"/><path class="ch-gold" d="m74 67 3-8 2 8 7 2-7 2-2 7-3-7-5-2Z"/>'
    case 'snow':
      return '<path d="M15 35 33 21h34l18 14M25 35l8-4h34l8 4M50 22v-9m-30 35q-7 8 0 18m60-18q7 8 0 18"/><path class="ch-wash" d="M50 33Q34 33 33 52l-7 14h48l-7-14Q66 33 50 33Z"/><path d="M32 55h36M30 60h40M46 67q4 12 8 0"/><path class="ch-gold" d="m50 39-5 6 5 6 5-6Z"/>'
    case 'battle':
      return (
        '<path d="M50 44Q49 26 35 19m15 25q1-18 15-25"/>' +
        ['', 'translate(100 0) scale(-1 1)']
          .map(
            (m) =>
              `<g transform="${m}"><path class="ch-wash" d="M48 45Q26 24 12 25q0 19 15 28-9 14 8 24 14-10 13-32Z"/><path d="M48 48 12 25m15 28 21-3-13 27"/><circle cx="29" cy="41" r="5"/></g>`,
          )
          .join('') +
        '<path class="ch-gold" d="m50 32-5 17 5 22 5-22Z"/>'
      )
    case 'cleared':
      return light + '<path d="M31 64h38L52 75H40Zm19-43-2-8m25 12 4-5m-46 6-3-6M15 40h8m56 0h6"/>'
    case 'end':
      return (
        '<g transform="translate(0 22) scale(1 .83)">' +
        lotus +
        '</g><g transform="translate(20 -1) scale(.58)">' +
        light +
        '</g>' +
        wave
      )
  }
}
function glyph(id: Story) {
  return `<svg class="ch-art" viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="47" opacity=".48"/><circle cx="50" cy="50" r="44" opacity=".26" stroke-dasharray="2 3 32 5"/>
    ${illustration(id)}</svg>`
}
const cross = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>'
const next = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>'
function guidance(j: Journey) {
  if (j.finished) return '故事已完结。未读的信件和没走过的路依然在等你。'
  if (j.lit) return '让岑七在霓光坊的街灯前按 E，敲响第二声钟。'
  if (j.ready) return '让陆舟回到长街，把灯芯装进第十三盏灯，随后切换到岑七。'
  if (!j.flow)
    return !j.read.has('lamp')
      ? '从桥头进入栖霞村。走到长街中央，在商铺对面找到街灯，按 E 查看。'
      : '穿过听竹林，往右上方进入莲舟泽。让陆舟在西岸疏通水车。'
  if (!j.power) return '回到栖霞村的第十三盏灯前，按 Tab 切换到霓光坊，接通电源。'
  if (j.sealed.size < 3) return '同一处印记，要让陆舟和岑七各触碰一次。到达后按 Tab 切换两界。'
  return '从鸣雪峰或紫晶窟进入丹枫关，穿过北侧关门，在殿中央挑战守门者。'
}

export class Chronicle {
  private journey: Journey
  private dialog = document.createElement('dialog')
  private page: Story | null = null
  private future = false
  constructor(
    journey: Journey,
    private chime: (bell: boolean) => void,
  ) {
    this.journey = journey
    const d = this.dialog
    d.className = 'chronicle'
    d.setAttribute('aria-labelledby', 'ch-title')
    d.addEventListener('keydown', (event) => {
      event.stopPropagation()
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.code === 'KeyN') {
        event.preventDefault()
        if (!event.repeat) this.page ? this.journal(this.future) : this.close()
      } else if (this.page && (event.code === 'Space' || event.code === 'KeyE')) {
        event.preventDefault()
        if (!event.repeat) this.close()
      }
    })
    d.onclick = (event) => {
      const button = (event.target as Element).closest('button')
      if (button?.dataset.story) {
        this.read(button.dataset.story as Story, this.future)
      } else if (button?.hasAttribute('data-journal')) {
        this.journal(this.future)
      } else if (this.page || button?.hasAttribute('data-dismiss')) this.close()
      else if (event.target === d) {
        const b = d.getBoundingClientRect()
        if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom)
          this.close()
      }
    }
    document.body.append(d)
  }
  get opened() {
    return this.dialog.open
  }
  close() {
    this.dialog.close()
  }
  private display(html: string, future: boolean, page: Story | null) {
    const d = this.dialog
    this.page = page
    this.future = future
    d.classList.toggle('ch-future', future)
    d.classList.toggle('ch-story', !!page)
    d.innerHTML = html
    if (!d.open) d.showModal()
    d.querySelector<HTMLButtonElement>('[data-dismiss]')?.focus({ preventScroll: true })
    d.scrollTop = 0
  }
  read(story: Story, future: boolean) {
    if (['start', 'letter', 'cleared', 'lamp'].includes(story)) this.chime(false)
    if (['snow', 'end'].includes(story)) this.chime(true)
    this.journey.read.add(story)
    this.journey.save()
    const [title, ...paragraphs] = stories[story]
    const chapter =
      story === 'start'
        ? '序章'
        : story === 'end'
          ? '终章'
          : '第 ' + String(order.indexOf(story)).padStart(2, '0') + ' 篇'
    this.display(
      `
      <div class="ch-artwork">${glyph(story)}</div>
      <div class="ch-reading">
        <div class="ch-top">
          <small>两界手记　/　${chapter}</small>
          <button aria-label="关闭故事" data-dismiss>${cross}</button>
        </div>
        <h2 id="ch-title">${title}</h2>
        <div class="ch-prose">${paragraphs.map((p) => `<p>${p}</p>`).join('')}</div>
        <div class="ch-options">
          <button type="button" data-journal><kbd>N</kbd> 手记</button>
          <button type="button" data-dismiss><kbd>E</kbd> 继续 ${next}</button>
        </div>
      </div>`,
      future,
      story,
    )
  }
  journal(future: boolean) {
    const j = this.journey
    const unlocked = order.filter((id) => id === 'start' || j.read.has(id))
    const seals = sealAreas
      .map((area) => {
        const bits = j.marks[area] ?? 0
        return `<div class="ch-site"><b>${nameOf(area, future)}</b>
        <span class="${bits & 1 ? 'ch-lit' : ''}">${bits & 1 ? '✓' : '○'} 陆舟</span>
        <span class="${bits & 2 ? 'ch-lit' : ''}">${bits & 2 ? '✓' : '○'} 岑七</span>
        </div>`
      })
      .join('')
    const shelf = unlocked
      .map(
        (id) => `<button data-story="${id}">
      ${glyph(id)}<span>${id === 'start' ? '序章 · ' : ''}${stories[id][0]}</span>${next}
    </button>`,
      )
      .join('')
    this.display(
      `
      <div class="ch-top">
        <h2 id="ch-title">两界手记</h2>
        <button aria-label="关闭手记" data-dismiss>${cross}</button>
      </div>
      <section class="ch-goal">
        <small>${j.finished ? '终章' : '当前目标'}</small>
        <h3>${j.next()}</h3>
        <div>${guidance(j)}</div>
      </section>
      ${j.power || Object.keys(j.marks).length ? `<div class="ch-seals">${seals}</div>` : ''}
      <div class="ch-index"><h3>往事</h3><span>${unlocked.length} / ${order.length}</span></div>
      <div class="ch-shelf">${shelf}</div>
      <div class="ch-help">${j.read.has('letter') ? '' : '长街东边，有一封等着签收的信。　'}<span>关闭手记后按 P 查看地图</span></div>`,
      future,
      null,
    )
  }
}
