import { ports } from './city-ports.ts'
import { north } from './city-north.ts'
// All dimensions are metres. Both realms have exactly the same collision surfaces.
// North is -Z. Visual layers can diverge without moving a single landing.
export type Site = {
  id: number
  kind: 'house' | 'stall' | 'tower' | 'crate' | 'awning' | 'rail' | 'bridge' | 'arena' | 'spring' | 'wall'
  x: number
  z: number
  w: number
  d: number
  h: number
  rise: number
  names: [string, string]
}
export function top(s: Site, _x: number, z: number) {
  const v = Math.min(1, (2 * Math.abs(z - s.z)) / s.d)
  return s.h + s.rise * (s.kind === 'bridge' ? 1 - v * v : 1 - v)
}
export const extent = 84
export const sites: Site[] = []
export type AddSite = typeof add
function add(
  kind: Site['kind'],
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  rise: number,
  jade: string,
  neon: string,
) {
  const s: Site = { id: sites.length, kind, x, z, w, d, h, rise, names: [jade, neon] }
  sites.push(s)
  return s
}
export const arena = add('arena', 0, 0, 10, 10, 0.19, 0, '问剑台', '零号擂台')
for (const x of [-17, 0, 17])
  add(
    'bridge',
    x,
    12.5,
    x === 0 ? 5 : 3.2,
    8,
    0.05,
    x === 0 ? 1.1 : 0.67,
    x === 0 ? '月影桥' : '石桥',
    x === 0 ? '弧光桥' : '连桥',
  )

// The east chain has no required gaps longer than one running double-jump.
// The next eave is always visible from the preceding crest.
export const ascent = [
  add('stall', 9, 7, 4.4, 3.4, 1.84, 0, '茶棚', '能量吧'),
  add('awning', 9, 2.8, 4.4, 2.1, 2.25, 0, '红绸棚', '投影棚'),
  add('house', 9, -4.3, 6.2, 6, 3.35, 0.92, '铸剑铺', '武装工坊'),
  add('house', 9, -13.3, 6.3, 6.3, 5, 1.16, '玉成坊', '晶核工坊'),
  add('tower', 9, -23.5, 7.1, 7, 7, 1.5, '摘星楼', '天眼塔'),
]
add('spring', 13.9, -1, 1.8, 1.8, 0.18, 0, '云鼓', '脉冲器')
add('rail', 17.8, -4.3, 9.8, 0.55, 2.42, 0, '剑脊', '磁轨')
add('house', 23.1, -4.9, 6.4, 6.8, 3.12, 0.98, '百草堂', '补给站')
add('house', 23.5, -14.4, 7.9, 7.2, 4, 1.12, '武馆', '模拟舱')
add('house', 21.5, -24.1, 8.1, 6, 5, 1.2, '藏书阁', '数据中心')
add('stall', 24, 6.1, 4.4, 4, 2.18, 0, '灯市', '灯市')
add('rail', 16.25, 7, 10.1, 0.53, 1.54, 0, '檐索', '磁轨')
// West market and courtyard
add('stall', -8.6, 6.8, 5, 3.3, 1.8, 0, '香茗', '冷萃')
add('house', -23, 5.2, 7, 6.6, 3.54, 1.08, '酒楼', '夜宴')
add('house', -9.5, -5.4, 6.6, 6, 4.12, 1, '听风客栈', '云栖酒店')
add('awning', -9.5, -1.55, 5, 1.7, 2.12, 0, '客栈雨棚', '酒店雨棚')
add('house', -20, -5, 8.1, 6.5, 3.36, 1.05, '灵兽铺', '飞行器行')
add('house', -25.1, -14.5, 8.1, 7.2, 4.45, 1.17, '桂香坊', '合成所')
add('house', -20, -24.3, 8.3, 5.7, 4.22, 1.16, '书院', '智库')
add('house', -11.35, -20.1, 6.8, 7.8, 5.35, 1.4, '鼓楼', '时钟塔')
add('rail', -14.4, -13, 11, 0.55, 1.24, 0, '晾绳', '磁轨')
add('spring', -9, -11, 1.9, 1.9, 0.18, 0, '云鼓', '脉冲器')
// South bank. Central approach left open from the tunnel to the bridge.
for (const side of [-1, 1]) {
  add('house', side * 11.5, 21.4, 6.6, 6.1, 3.51, 1.06, side < 0 ? '渡口' : '驿站', side < 0 ? '船坞' : '快递站')
  add('house', side * 23.5, 22, 7.2, 7.2, 4.4, 1.3, side < 0 ? '船行' : '马厩', side < 0 ? '货运站' : '机库')
  add('stall', side * 6.3, 19, 3.35, 3.15, 1.84, 0, side < 0 ? '花市' : '灯市', side < 0 ? '花市' : '灯市')
  add('rail', side * 11.5, 16.4, 8.8, 0.53, 1.13, 0, '木栏', '磁轨')
  add('spring', side * 19.1, 18.6, 1.8, 1.8, 0.18, 0, '云鼓', '脉冲器')
  // Only the short bastions remain. The two avenues and the canal
  // stay accessible from the courtyards without a detour to the gates.
  add('wall', side * 7.25, 29.45, 7.3, 1.1, 2.75, 0, '南城墙', '南环')
  add('wall', side * 10.3, -29.45, 13.4, 1.1, 3.45, 0, '北城墙', '北环')
  // A wide low bridge lets a run from the water spill straight into a battle.
  add('bridge', side * 39, 12.5, 7, 8, 0.05, 0.48, side < 0 ? '西津桥' : '东津桥', side < 0 ? '西连桥' : '东连桥')
  // Elevated approaches on both sides of each fight, with clear lines
  // on the ground for players who want to cross without engaging.
  add(
    'house',
    side * 39,
    -12.8,
    9.4,
    6.9,
    3.55,
    1.2,
    side < 0 ? '听潮楼' : '鸣金楼',
    side < 0 ? '货运总站' : '巡防站',
  )
  add('rail', side * 30.95, -12.8, 7.1, 0.65, 3.74, 0, '连檐索', '滑轨')
  add('spring', side * 32.35, -9.65, 2, 2, 0.18, 0, '登楼鼓', '升降器')
  add('stall', side * 49.4, -4.3, 4, 4.8, 1.82, 0, side < 0 ? '茶亭' : '驿亭', side < 0 ? '加气站' : '充电站')
  add('spring', side * 49, -8.25, 2, 2, 0.18, 0, '云鼓', '脉冲器')
  add(
    'house',
    side * 39,
    22.7,
    10.3,
    7.6,
    4.4,
    1.3,
    side < 0 ? '漕运行' : '演武堂',
    side < 0 ? '物流局' : '战术厅',
  )
  // Scale the north parapet from a drum on either side.
  add('spring', side * 14, -26.05, 1.95, 1.95, 0.18, 0, '登城鼓', '升降器')
  add('awning', side * 14, -27.98, 3.4, 1.5, 2.23, 0, '城头棚', '巡检台')
}
// Outer wards are added here to share all collision surfaces between the two realms.
// Move the four wards outwards as coherent groups so roof-to-roof
// jumps within a ward keep their original distances.
north((kind, x, z, ...args) => add(kind, x, z - 24, ...args))
ports((kind, x, z, ...args) => {
  if (z > 46 || Math.abs(x) < 30) return add(kind, x, z + 24, ...args)
  return add(kind, x + 24 * Math.sign(x), z, ...args)
})
export const tower = ascent.at(-1)!
export const points = [
  { x: 0, z: 19, heading: 0, label: '南市 · 河岸', neon: '南岸 · 集市' },
  { x: 9, z: 9.8, heading: 0, label: '飞檐 · 试跳', neon: '天眼 · 试跳' },
  { x: -12, z: 16, heading: 0, label: '水巷 · 掠水', neon: '冷却渠 · 掠水' },
  { x: 0, z: 6.4, heading: 0, label: '擂台 · 交手', neon: '擂台 · 交手' },
  { x: 0, z: 26, heading: Math.PI, label: '南门 · 隧道', neon: '南闸 · 隧道' },
  { x: -10.7, z: -13, heading: Math.PI / 2, label: '西坊 · 滑轨', neon: '西区 · 磁轨' },
  { x: 9, z: -3.6, heading: 0, label: '屋脊 · 回身', neon: '工坊 · 回身' },
  { x: 13.9, z: 1.25, heading: 0, label: '东坊 · 弹跳', neon: '东区 · 脉冲' },
  { x: 0, z: -64, heading: 0, label: '北境 · 山谷', neon: '北境 · 总部' },
  { x: 64, z: 0, heading: -Math.PI / 2, label: '东郊 · 遗迹', neon: '东郊 · 中继区' },
  { x: 0, z: 70, heading: Math.PI, label: '南郊 · 云上渡', neon: '南郊 · 空港' },
  { x: -64, z: 0, heading: Math.PI / 2, label: '西港 · 水乡', neon: '西港 · 磁浮港' },
  { x: -58, z: -63, heading: -Math.PI / 2, label: '竹林 · 飞索', neon: '机械林 · 光纤' },
  { x: 42, z: -75, heading: 0, label: '云崖 · 观瀑', neon: '水冷峡谷 · 飞瀑' },
  { x: 62, z: -2, heading: 0, label: '烽台 · 飞檐', neon: '信标 · 攀升' },
  { x: -20.4, z: 79.5, heading: -Math.PI / 2, label: '悬索 · 凌空', neon: '空港 · 双轨' },
  { x: -78, z: 7.15, heading: 0, label: '船坞 · 绞盘', neon: '船坞 · 货轨' },
  { x: -20, z: 0.4, heading: 0, label: '西市 · 灵兽铺', neon: '西区 · 飞行器行' },
  { x: 9, z: -9, heading: 0, label: '东坊 · 玉成坊', neon: '东区 · 晶核工坊' },
  { x: -9.5, z: -0.2, heading: 0, label: '西市 · 听风客栈', neon: '西区 · 云栖酒店' },
  { x: 0, z: -7.8, heading: 0, label: '北街', neon: '北街' },
  { x: 39, z: 8.8, heading: 0, label: '东津桥', neon: '东连桥' },
  { x: -39, z: 8.8, heading: 0, label: '西津桥', neon: '西连桥' },
  { x: 9, z: 0, heading: 0, label: '铸剑铺', neon: '武装工坊' },
]
