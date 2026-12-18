import { Vector3 } from 'three/webgpu'
import { ambientEnemy, type SentinelPose, type WildKind } from './combat.ts'
import { floorPoint } from './region-view.ts'
import { groundPoint } from './bridge.ts'
import { sites, constrainTo, isArea, nameOf, type Area, type Stop } from './world.ts'

const key = 'between-worlds.journey.v1'
export type Place = Stop | { kind: 'wheel' | 'lamp' | 'letter' | 'echo'; position: Vector3 }
type Encounter = { index: number; at: Vector3; kinds: WildKind[]; pose: SentinelPose }
const point = (area: Area, x: number, y: number) =>
  (area === 'bridge' ? groundPoint : floorPoint)(x, y).multiplyScalar(sites[area].scale)
export const landmarks: Partial<Record<Area, Place[]>> = {
  bridge: [{ kind: 'echo', position: point('bridge', 624, 384) }],
  marsh: [{ kind: 'wheel', position: point('marsh', 289, 406) }],
  market: [
    { kind: 'lamp', position: point('market', 1030, 658) },
    { kind: 'letter', position: point('market', 2190, 446) },
  ],
}
export const obstaclesFor = (area: Area) =>
  [...sites[area].stops, ...(landmarks[area] ?? [])]
    .filter((s) => s.kind !== 'gate' && s.kind !== 'letter' && s.kind !== 'altar' && s.kind !== 'echo')
    .map((s) => s.position)
export const stories = {
  start: [
    '桥上有一盏灯，倒影亮在六百年后。',
    '洪水将至，第二声钟一响，陆舟就得开闸。守桥人手里还剩一盏空灯。桥下忽然传来两短一长。小时候，妹妹小满追不上他，就这样敲桥栏，要他等一等。',
    '六百年后，夜班信使岑七正吃着冷饭。她把家传的莲花饭盒放在桥栏上。两短一长，盒底竟也响了。新订单的收件人叫陆舟，地址在水库底下。',
  ],
  letter: [
    '寄往一条不存在的街',
    '哥，别照官册点灯。渡船上有十二家，矿井里还有一家。孩子们都在我这儿，饭也分完了。你若看见水里的灯亮了，就等我。',
    '信纸沾着紫色的矿粉。六百年后的投递系统上，寄件人一栏写着“小满”。',
  ],
  lamp: [
    '第十三盏灯',
    '陆舟把灯挂上空钩。巷子里有十二家人的门牌，灯上却写着“十三”。水里，一只戴着金属手套的手也握住了它。',
    '玻璃里的人指向莲舟泽。水闸占着整座城的电，老水车要是能再转一圈，备用发电机就能让渡船复航。',
  ],
  wheel: [
    '水往低处走，声音却往上走',
    '陆舟割断绞住轮轴的缆绳。第一圈水花甩上青石，第二圈，停了六百年的发电机亮了一格。',
    '“我听得见你了。”岑七在杂音里报出自己的名字。她要回霓光坊，把这股电送上街灯。',
  ],
  power: [
    '停航六百年的船',
    '岑七合上旁路开关。整条长街的灯次第亮起，唯独第十三盏还缺一根灯芯。西埠的船铃响了。',
    '她把一条航线发给陆舟。穿过西埠的灯影，就能直达莲舟泽。灯罩上浮出三处印记，指向莲舟泽、紫晶窟和鸣雪峰。',
  ],
  marsh: [
    '水纹印 · 最后一趟船',
    '陆舟摸到船底十三道刻痕。最浅的一道边上，有一朵小满常绣的莲花。',
    '岑七把刻痕叠在星港声呐上。湖面下还有一条通往矿道的泄洪渠。让渡船逆水进去，就能接走被困的人。',
  ],
  mine: [
    '石纹印 · 无名的一户',
    '矿工用紫晶在墙上写下孩子们的名字。最末一行是小满的字，写着“我们等到第二声钟”。',
    '岑七从废弃的考勤机里恢复了第十三户的记录。龙芯一直算错了撤离人数。那些守着矿井的光核，正一遍遍发送被困者的心跳。',
  ],
  snow: [
    '钟纹印 · 迟来的回声',
    '陆舟敲响雪峰的旧钟。山谷里传来第一声回音，丹枫关两旁的火盆接连燃起。',
    '岑七把极光站的发射频率调到钟声上。她终于知道第二声从哪里来。那是她自己，在六百年后敲给陆舟的。',
  ],
  battle: [
    '伏龙殿 · 守门者',
    '满殿飞蛾绕着一盏熄灭的灯。母机的最后一条指令仍在闪烁。“还有一户未归，禁止开闸。”',
    '击破失控的外壳，把它守住的灯芯送回长街。',
  ],
  cleared: [
    '灯芯',
    '蛾群散去，露出一片烫手的晶片。上面存着一段被重复了六百年的敲击声。两短，一长。',
    '水纹引路，石纹记名，钟纹报信。三道印记齐了，就带灯芯回长街。',
  ],
  end: [
    '尾声 · 请等一等',
    '陆舟举着灯，看到小满把最后一个孩子抱上渡船。岑七那头，第十三户终于从灰色变成了金色。第二声钟穿过水面。陆舟松开闸索，洪峰擦着船尾奔进了空渠。',
    '天亮了。订单上跳出“已签收”。岑七下楼买早饭。昨天还通向水库的台阶，今天通向一条老街。面馆墙上挂着一幅旧画，小满正把那只莲花饭盒递给船上最小的女孩。盒底又响了两短一长。',
    '这一次，是在说谢谢。',
  ],
} as const
export type Story = keyof typeof stories
export const sealAreas: Area[] = ['marsh', 'mine', 'snow']
export class Journey {
  area: Area = 'bridge'
  visited = new Set<Area>(['bridge'])
  caches = new Set<Area>()
  marks: Partial<Record<Area, number>> = {}
  read = new Set<Story>()
  flow = false
  power = false
  cleared = false
  finished = false
  lit = false
  packs: Encounter[] = []
  stops: Place[] = []
  current = -1
  constrain = constrainTo(sites.bridge.bounds)
  get sealed() {
    return new Set(sealAreas.filter((k) => this.marks[k] === 3))
  }
  get bell() {
    return this.marks.snow === 3
  }
  get ready() {
    return this.power && this.cleared && this.sealed.size === 3
  }
  get inCity() {
    return this.area === 'market'
  }
  get active() {
    return this.packs.filter((pack) => pack.pose.visible).map((pack) => pack.pose)
  }
  constructor() {
    try {
      const save = JSON.parse(localStorage.getItem(key) || 'null')
      if (save) {
        this.visited = new Set(save.visited.filter(isArea))
        this.caches = new Set(save.caches.filter(isArea))
        this.read = new Set(save.read.filter((k: Story) => k in stories))
        this.marks = save.marks ?? {}
        this.flow = !!save.flow
        this.power = !!save.power
        this.cleared = !!save.cleared
        this.finished = !!save.finished
        this.lit = !!save.lit || this.finished
      }
    } catch {
      /* Private sessions keep the journey in memory. */
    }
    this.setArea('bridge')
  }
  save() {
    const { visited, caches, marks, read, flow, power, cleared, finished, lit } = this
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          visited: [...visited],
          caches: [...caches],
          marks,
          read: [...read],
          flow,
          power,
          cleared,
          finished,
          lit,
        }),
      )
    } catch {}
  }
  setArea(area: Area) {
    this.area = area
    this.visited.add(area)
    this.stops = [...sites[area].stops, ...(landmarks[area] ?? [])]
    this.packs = sites[area].packs.map(({ at, kinds }, index) => ({
      index,
      at,
      kinds,
      pose: ambientEnemy(kinds[0], at, 0),
    }))
    this.current = -1
    this.constrain = constrainTo(sites[area].bounds)
    this.save()
  }
  patrol(time: number, player: Vector3) {
    let nearest: Encounter | undefined
    for (const pack of this.packs) {
      const { pose, at, index } = pack
      if (!pose.visible) continue
      const t = time * 0.72 + index * 4.9
      pose.time = time
      pose.position.set(at.x + Math.sin(t) * 0.57, 0, at.z + Math.cos(t) * 0.46)
      this.constrain(pose.position)
      const d = pose.position.distanceTo(player)
      pose.angle =
        d < 5 ? Math.atan2(player.x - pose.position.x, player.z - pose.position.z) : 0.72 + Math.sin(t) * 0.73
      if (d < 3.38 && (!nearest || nearest.pose.position.distanceTo(player) > d)) nearest = pack
    }
    return nearest
  }
  // Each rescue requires a physical action in each era, even if the
  // player found the seals or cleared the sanctuary out of order.
  light(future: boolean) {
    if (this.finished) return 'revisit'
    if (!this.ready) return 'waiting'
    if (!this.lit && future) return 'needKeeper'
    if (!future) {
      this.lit = true
      this.save()
      return 'needCourier'
    }
    this.finished = true
    this.save()
    return 'rescued'
  }
  next(future = false) {
    if (this.finished) return '灯火长明 · 自由探索'
    if (this.lit) return '岑七 · 在同一盏灯前敲响第二声钟'
    if (this.ready) return '陆舟 · 回长街点亮第十三盏灯'
    if (!this.read.has('lamp') && !this.flow) return '到' + nameOf('market', future) + '长街，查看第十三盏灯'
    if (!this.flow) return future ? '去星港，切回古代疏通水车' : '去莲舟泽，转动老水车'
    if (!this.power) return future ? '回霓光坊，接通长街的灯网' : '切到未来，在霓光坊接通街灯'
    if (this.sealed.size < 3)
      return (
        '双界印记 ' +
        this.sealed.size +
        '/3 · ' +
        sealAreas
          .filter((k) => !this.sealed.has(k))
          .map((k) => nameOf(k, future))
          .join('、')
      )
    return future ? '穿过朱雀闸，取回龙芯的灯芯' : '穿过丹枫关，取回伏龙殿的灯芯'
  }
}
