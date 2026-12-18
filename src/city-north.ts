import type { AddSite } from './city-map.ts'

// Two east–west lines bracket the open forecourt at z = -46. Both gateway
// lanes at x = ±42 stay passable beneath their high wires or alongside them.
export function north(add: AddSite) {
  // Western bamboo village. The first complete chain runs east at z = -39.
  add('stall', -54, -39, 4.4, 3.8, 1.74, 0, '竹茶', '电茶')
  add('rail', -46, -39, 10, 0.63, 2.04, 0, '飞竹索', '光纤轨')
  add('house', -35.5, -39, 6.4, 5.5, 2.6, 0.71, '听竹居', '存储站')
  add('awning', -28, -39, 4, 3.1, 3.48, 0, '竹篷', '遮光棚')
  add('rail', -19.8, -39, 10.3, 0.66, 3.9, 0, '听风索', '悬浮轨')
  add('house', -9.4, -39, 7, 6, 4.21, 0.93, '听风阁', '风力站')
  add('spring', -31.1, -35.9, 1.85, 1.85, 0.18, 0, '竹鼓', '脉冲器')
  add('crate', -26.1, -41.75, 1.75, 1.65, 0.85, 0, '竹篓', '电池箱')
  add('house', -51.4, -54.5, 7.1, 5.1, 3.2, 1, '青篁村', '机械林')
  add('stall', -35, -53.1, 4.15, 3.6, 1.86, 0, '山货', '矿石')
  add('house', -26.2, -54.2, 6.45, 6.2, 2.85, 0.77, '药庐', '基因舱')
  add('crate', -37.9, -51.7, 1.4, 1.4, 0.75, 0, '药箱', '样本箱')

  // Northern ridge. Step up via either gallery, then crest the temple.
  add('house', -16, -54, 7.2, 6, 4.12, 0.94, '藏经阁', '档案库')
  add('rail', -8.55, -54, 5.91, 0.62, 5.58, 0, '飞云索', '云轨')
  add('tower', 0, -54, 9, 7, 5.73, 1.26, '栖云寺', '科技总部')
  add('house', 10.4, -54, 6.9, 6.3, 4.38, 1.04, '钟阁', '谐振站')
  add('rail', 20.56, -54, 11.7, 0.63, 4.55, 0, '栖霞索', '主干线')
  add('house', 31.65, -54, 6.9, 5.9, 3.1, 0.86, '观瀑亭', '水冷站')
  add('spring', 34.8, -49.2, 1.95, 1.95, 0.18, 0, '水鼓', '脉冲器')
  add('spring', -16, -49, 1.95, 1.95, 0.18, 0, '云鼓', '脉冲器')

  // Riverwatch. Leave an uninterrupted view north to the falls.
  add('tower', 52.1, -54, 7.3, 6, 5.82, 1.28, '飞瀑塔', '泵控塔')
  add('awning', 52.1, -48.9, 5.3, 2.1, 3.23, 0, '看台', '检修台')
  add('spring', 56.3, -48.6, 1.94, 1.94, 0.18, 0, '潮鼓', '脉冲器')
  add('house', 13.6, -38.3, 7.6, 6.9, 4.43, 1.08, '北驿', '北枢纽')
  add('rail', 22, -38.3, 7.9, 0.63, 4.03, 0, '栈索', '配电轨')
  add('house', 31.3, -38.3, 7.1, 6, 2.93, 1.04, '石坊', '锻造厂')
  add('crate', 33.65, -33.9, 1.75, 1.55, 1, 0, '石箱', '冷凝箱')
  add('stall', 52, -38.3, 4.4, 3.9, 1.96, 0, '鱼市', '藻池')
}
