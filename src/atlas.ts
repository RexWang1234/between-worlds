import { areas, nameOf, sites, type Area } from './world.ts'
import './atlas.css'
const { cos, sin } = Math

// Two layouts keep the same paths and travel rules on narrow displays.
type Spot = {
  wide: [number, number]
  tall: [number, number]
}
const positions: Record<Area, Spot> = {
  market: { wide: [8.5, 47], tall: [17, 13] },
  bridge: { wide: [22, 61], tall: [49, 11] },
  bamboo: { wide: [35, 41], tall: [82, 13] },
  marsh: { wide: [49, 23], tall: [76, 39] },
  snow: { wide: [66, 24], tall: [78, 63] },
  mine: { wide: [55, 72], tall: [31, 41] },
  ruins: { wide: [78, 59], tall: [33, 65] },
  vault: { wide: [91, 35], tall: [52, 87] },
}
// Read routes from the same gates the player actually uses.
type Road = [Area, Area]
const walking: Road[] = []
for (const [i, id] of areas.entries()) {
  for (const stop of sites[id].stops) {
    // The optional ferry is not part of the always-open walking paths.
    if (stop.kind !== 'gate' || i >= areas.indexOf(stop.dest)) continue
    if (id === 'market' && stop.dest === 'marsh') continue
    walking.push([id, stop.dest])
  }
}
const sealSites = areas.filter((id) => sites[id].stops.some((stop) => stop.kind === 'seal'))
function route(from: Area, to: Area, roads: Road[]) {
  const seen = new Set([from])
  const paths = [[from]]
  for (const path of paths) {
    const at = path[path.length - 1]
    if (at === to) return path
    for (const [a, b] of roads) {
      const next = a === at ? b : b === at ? a : null
      if (next && !seen.has(next)) {
        paths.push([...path, next])
        seen.add(next)
      }
    }
  }
  return []
}

function temple(x: number, y: number, s: number) {
  return `<g transform="translate(${x} ${y})scale(${s})">
    <path class="paper" d="M-19 0v-18h38V0z"/>
    <path class="roof" d="M-27-17q10 3 22-11H7q10 13 20 10l-6 5h-42z"/>
    <path d="M-22-13h44M-14-12V0M14-12V0M-5 0v-10H5V0M-8-24l-7 7m25-6 6 6M0-27v-4"/>
    <path class="sun" d="M-11-10h3v5h-3zM8-10h3v5H8z"/>
    </g>`
}
function spire(x: number, y: number, w: number, h: number) {
  return `<g transform="translate(${x} ${y})"><path class="roof" d="M0 0v-${h - 5}l${w} -6V0Z"/>
  <path class="lit" d="M${w * 0.33}-5v-${h - 14}M${w * 0.72}-13v-${h - 21}"/></g>`
}
const ridge =
  '<path class="paper" d="M6 59l16-21 7 4L51 8l13 22 4-3 24 32-32-2-16 4z"/><path class="roof" d="M12 58l12-16 9 6-6 2-5 7m20 1 6-16 8 7-4-13 7-6 4 5-12-27 21 32-7-2 11 17-17-10 5 12Z"/><path d="M25 54l11-8 4-13 4 4 7-10 4 5M68 33l11 15m-9-5 9 12"/>'
const wave = '<path d="M6 52q5 3 16 1l12-1m9 1 10 2 16-1q16-4 23-1M15 58h15l8-1m15 3h26M26 63h25"/>'
const jewels =
  '<path class="paper" d="M17 59 9 38l11-4 14 16-4-28 14-17 11 12 1 22 16-17 13 5-8 26 9-4 4 10-32-3-14 4z"/><path class="roof" d="m30 22 11 1 3 37-10-10m22-10-5 17 17-10 4-25 3 13 10-8-8 26-24 5m-25-3-9-14 3 13Z"/><path d="m30 22 13 1L55 17M44 5l-1 18m13 15-9 20M9 38l11 5 1-8m8 22L19 42m38-3 18-4-9 17"/>'
function grove(x: number, y: number, tilt: number) {
  return `<g transform="translate(${x} ${y})rotate(${tilt})"><path d="M0 0Q3-21 0-46M-3-12h7m-6-16h6M1-21l13-11m-14-3-10-3"/><path class="roof" d="M11-30q13 2 14-5-8 5-14 5Zm-6 5Q16-29 22-17L5-25Zm-15-13q-10 0-13 9 11-1 13-9Zm-1 0q4-8-10-8Zm17 8q0-10 8-12-4 10-8 12Zm-6-14q-4-9-9-9Z"/></g>`
}
function icon(id: Area, night: boolean) {
  switch (id) {
    case 'market':
      return night
        ? spire(16, 56, 18, 31) + spire(37, 56, 17, 52) + spire(57, 56, 21, 36) + temple(67, 58, 0.77)
        : temple(57, 44, 1.12) +
            temple(29, 56, 0.84) +
            temple(67, 58, 0.73) +
            '<path d="M35 17q3-2 0-5t0-6M82 31l3-11 6 6"/>'
    case 'bridge':
      return (
        (night
          ? '<path class="roof" d="M13 48V20h6v27m62 0V20h6v28M5 36h90l-9 6H15Z"/><path d="M16 20q36 31 68 0M16 22 4 36m80-14 11 14M30 29v7m40-7v7"/><path class="lit" d="M8 39H92M16 23v-8m68 8v-8"/>'
          : '<path class="paper" d="M4 48q44-47 92 0l-23 3q-21-39-46 0Z"/><path d="M4 37q45-46 92-1M4 32v15m12-23v14m13-20v13M43 12v13m13-13v13m14-9v14m14-6v16m12-10v18"/><path class="roof" d="M4 48q46-43 91 0L80 50q-30-37-59 0Z"/>') +
        wave
      )
    case 'bamboo':
      return night
        ? '<path class="paper" d="M10 55a40 40 0 0 1 80 0Z"/><path d="M34 55q0-40 16-40t17 40M16 33h68M9 50h82"/> ' +
            grove(50, 51, 9)
        : grove(27, 61, -9) + grove(50, 55, 11) + grove(70, 62, 6)
    case 'snow':
      return (
        ridge +
        (night
          ? '<path class="roof" d="M43 51V30h18v21l5 4H38Z"/><path class="lit" d="M46 35h12M51 24V11m-6 5q5-9 12 0m-16-5q9-14 20 0"/>'
          : '<path d="M10 23h20m-13 4h9m49-10h12m-5-5h11"/>')
      )
    case 'marsh':
      return (
        (night
          ? '<path class="roof" d="M6 45l14 6h53l22-15-40 8-7-14-16-3 7 16ZM52 9v11l29 5-2-6-17-2Z"/><path class="lit" d="M24 47h19m14 0 17-3M58 24l12 3"/><path d="M19 34V12l13 10H19m-6 10h16"/>'
          : '<path class="roof" d="M9 40q36 13 79-2L74 51H28q-13-4-19-11Z"/><path class="paper" d="M48 9q-5 16-25 28l23 2Zm4 6 21 16-21 6Z"/><path d="M49 6v38m-8-20 5 1m-11 6 10 1m10-8 9 4m-16-19 15-5-2 9z"/>') +
        wave
      )
    case 'mine':
      return jewels + (night ? '<path class="lit" d="m23 52-7-13m28 12V27l8-5m15 22 8-13"/>' : '')
    case 'ruins':
      return night
        ? '<path class="roof" d="M4 59h21l6-26 20-7 21 7 4 26h17L84 17H13Z"/><path class="lit" d="M21 24h60M13 50l5-21m71 19-7-19M38 19V9h25v10"/>'
        : '<path class="paper" d="M8 59V29h84v30H61V46a11 11 0 0 0-22 0v13Z"/><path d="M12 37h17m42 0h17M16 44h9m51 0h11M9 51h20m44 0h15M18 9v19m64-18v18"/><path class="sun" d="M18 9 3 4l5 10 10 2m64-6 13-8-1 9-12 5Z"/>' +
            temple(50, 32, 0.94)
    case 'vault':
      return night
        ? '<circle class="roof" cx="50" cy="34" r="28"/><path class="lit" d="M12 46 26 18h48l14 28Zm82 6H6M50 9v50M34 34h32"/><path class="sun" d="m50 17 11 17-11 17-11-17Z"/>'
        : temple(50, 30, 0.89) + temple(50, 43, 1.05) + temple(50, 58, 1.3) + '<path d="M30 63h40M37 59h26"/>'
  }
}

function backdrop(night: boolean) {
  const horizon = night
    ? Array.from({ length: 47 }, (_, i) => {
        const x = i * 22,
          h = 33 + 101 * (0.5 + 0.5 * cos(i * 0.31)) * (0.55 + 0.45 * sin(i * 47))
        return `<rect x="${x}" y="${420 - h}" width="19" height="${h}"/>`
      }).join('')
    : ''
  return `<svg class="at-land" viewBox="0 0 1000 420" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="at-mist" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>
      <pattern id="at-grid" width="23" height="23" patternUnits="userSpaceOnUse"><path d="M23 0H0V23" fill="none" stroke="currentColor" stroke-width=".7" opacity=".17"/></pattern>
      <path id="at-peaks" d="M-15 133 4 89l21 4 34-42 14 2L91 19l28 31 14-1 16 18 10-12 12 8 23-8 22-25 29 39 16-6 33 35 13-3 20 9 25-16 43 16 72 28L545 94l20 9 39-15 22 23 45-29 8 29 30-13 31-38 17 17 17-38 20 31 25-22 11 12 40-41 21 28 8-3 16 16 22 4 15-19 8 8 22-21 36 30v131H-15Z"/>
    </defs>
    <g fill="url(#at-mist)">
      <use href="#at-peaks"/><use href="#at-peaks" transform="translate(-80 32)scale(1.17 1)"/>
      <use href="#at-peaks" transform="translate(1000 472)scale(-1 -1)"/>
    </g>
    <path d="M-44 304Q125 250 237 314T445 300C543 215 488 172 641 165S933 273 1040 202" fill="none" stroke="currentColor" opacity=".086" stroke-width="29"/>
    <path d="M-44 303Q122 252 231 311T438 295C538 211 485 172 642 162S935 273 1040 199" fill="none" stroke="currentColor" opacity=".28" stroke-width="1.3"/>
    <g fill="currentColor" opacity=".18">${horizon}</g>
    ${night ? '<rect width="100%" height="100%" fill="url(#at-grid)"/>' : ''}
    <g fill="none" stroke="currentColor" stroke-width="1.6" opacity=".42">
      <path d="M9 113h91q13 0 11-9-2-7-8-2t10 5h31m-81 12h89M690 346h108q10 0 9-7t-7-1q-4 4 14 4h21m-3 10h20m-509-15h99m-59 8h35M881 69h109m-94 9h46"/>
      <path d="M312 72q6-8 13 2 6-13 16-11m-45 21q5-6 10 0 4-8 13-7m536 208q7-9 14 2 4-13 22-14"/>
    </g>
    </svg>`
}

function lines(layout: 'wide' | 'tall', canVisit: (id: Area) => boolean, night: boolean, roads: Road[]) {
  const sx = layout === 'wide' ? 10 : 6,
    sy = layout === 'wide' ? 4.2 : 8
  const paths = roads
    .map(([a, b], i) => {
      const [x, y] = positions[a][layout],
        [dx, dy] = positions[b][layout]
      const bend = (i % 2 ? 1 : -1) * 3
      const mx = (x + dx) / 2,
        my = (y + dy) / 2
      const ferry = i === walking.length
      const path = ferry
        ? layout === 'wide'
          ? 'M85 197 Q205 -10 490 97'
          : 'M102 104 Q54 300 456 312'
        : night && layout === 'tall'
          ? `M${x * sx} ${y * sy}L${x * sx} ${my * sy} ${dx * sx} ${my * sy} ${dx * sx} ${dy * sy}`
          : night
            ? `M${x * sx} ${y * sy}L${mx * sx} ${y * sy} ${mx * sx} ${dy * sy} ${dx * sx} ${dy * sy}`
            : `M${x * sx} ${y * sy}Q${(mx + bend) * sx} ${(my - bend) * sy} ${dx * sx} ${dy * sy}`
      return `<path data-link="${i}" class="${ferry ? 'ferry ' : ''}${canVisit(a) && canVisit(b) ? 'known' : ''}" d="${path}"/>`
    })
    .join('')
  return `<svg class="at-links at-${layout}" viewBox="0 0 ${sx * 100} ${sy * 100}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`
}

export class Atlas {
  private dialog = document.createElement('dialog')
  private travel: (area: Area) => void
  constructor(travel: (area: Area) => void) {
    this.travel = travel
    const d = this.dialog
    d.className = 'atlas'
    d.setAttribute('aria-labelledby', 'at-title')
    d.addEventListener('keydown', (event) => {
      event.stopPropagation()
      if (event.code === 'KeyP' && !event.repeat && !event.metaKey && !event.ctrlKey) {
        event.preventDefault()
        this.close()
      }
    })
    d.addEventListener('click', (event) => {
      if (event.target !== d) return
      const bounds = d.getBoundingClientRect()
      if (
        event.clientX < bounds.left ||
        event.clientX > bounds.right ||
        event.clientY < bounds.top ||
        event.clientY > bounds.bottom
      )
        this.close()
    })
    document.body.append(d)
  }
  get opened() {
    return this.dialog.open
  }
  close() {
    this.dialog.close()
  }
  show(
    area: Area,
    future: boolean,
    visited: ReadonlySet<Area>,
    locked: boolean,
    seals: number,
    completed: boolean,
    sealed?: ReadonlySet<Area>,
    powered = false,
  ) {
    const roads: Road[] = powered ? [...walking, ['market', 'marsh']] : walking
    const d = this.dialog
    const label = (id: Area) => nameOf(id, future)
    const known = (id: Area) => id === 'bridge' || id === area || visited.has(id)
    const landmark = (id: Area) => {
      const {
        wide: [x, y],
        tall: [mx, my],
      } = positions[id]
      const here = id === area
      const seal = sealSites.includes(id)
      const found = sealed?.has(id) ?? seals === sealSites.length
      const status = here ? '所在位置' : !known(id) ? '查看路线' : locked ? '战斗中暂不能传送' : '传送'
      const note = seal
        ? found
          ? '已获得印记'
          : '印记所在地'
        : id === 'vault'
          ? completed
            ? '副本已通关'
            : '副本'
          : ''
      const stamp =
        seal || id === 'vault'
          ? `<span class="at-stamp ${seal ? (found ? 'found' : '') : 'boss'}">${seal ? (found ? '✓' : '印') : completed ? '✓' : '战'}</span>`
          : ''
      return `<button type="button" data-site="${id}" class="at-place ${known(id) ? 'known' : ''}" aria-label="${label(id)}" title="${[label(id), status, note].filter(Boolean).join(' · ')}" aria-current="${here ? 'location' : 'false'}"
      style="--x:${x}%;--y:${y}%;--mx:${mx}%;--my:${my}%">
      <svg viewBox="0 0 100 69" aria-hidden="true">${icon(id, future)}</svg>
      <span class="at-label">${label(id)}</span>${stamp}</button>`
    }
    d.classList.toggle('at-night', future)
    d.innerHTML = `
      <div class="at-head">
        <svg class="at-compass" viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="16"/>
          <path d="M20 0v4m0 32v4M0 20h4m32 0h4M9 31l7-15 15-7-7 15Z"/>
          <path fill="currentColor" d="M16 16 31 9l-7 15Z"/>
        </svg>
        <h2 id="at-title">${future ? '两界航图' : '江湖舆图'}</h2>
        <span class="at-seals">印记　<b>${seals}</b> / ${sealSites.length}</span>
        <button class="at-close" aria-label="关闭地图" autofocus><svg viewBox="0 0 24 24"><path d="M5 5l14 14M5 19 19 5"/></svg></button>
      </div>
      <div class="at-chart">
        <div class="at-sun"></div>${backdrop(future)}
        ${lines('wide', known, future, roads)}${lines('tall', known, future, roads)}
        ${areas.map(landmark).join('')}
      </div>
      <div class="at-key">
        <span class="at-here">所在位置</span><span class="at-fast">${locked ? '已到访' : '可传送'}</span><span class="at-unknown">待探索</span>
        <span class="at-treasure">印记</span>
      </div>
      <div class="at-message" role="status"></div>`
    const info = d.querySelector<HTMLElement>('.at-message')!
    const hint = locked
      ? '战斗中无法传送 · 点选地点查看路线'
      : powered
        ? '西埠渡船已复航 · 点击已到访地点传送，其他地点查看路线'
        : '点击已到访的地点出发，点选未到访的地点查看路线'
    info.textContent = hint
    d.querySelector<HTMLButtonElement>('.at-close')!.onclick = () => this.close()
    const buttons = d.querySelectorAll<HTMLButtonElement>('button[data-site]')
    for (const button of buttons) {
      const id = button.dataset.site as Area
      button.onclick = () => {
        if (!locked && id !== area && known(id)) {
          this.close()
          this.travel(id)
          return
        }
        const path = route(area, id, roads)
        for (const el of buttons) el.classList.toggle('at-target', el === button && id !== area)
        for (const link of d.querySelectorAll<SVGPathElement>('[data-link]')) {
          const [a, b] = roads[Number(link.dataset.link)]
          const used = path.some(
            (node, i) => i > 0 && ((node === a && path[i - 1] === b) || (node === b && path[i - 1] === a)),
          )
          link.classList.toggle('at-route', used)
        }
        info.textContent = id === area ? hint : (locked ? '战斗中 · ' : '路线 · ') + path.map(label).join(' → ')
      }
    }
    if (!d.open) d.showModal()
  }
}
