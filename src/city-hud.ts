import { skillHud } from './city-skill-hud'
import { skillDefs } from './city-skills'
import { points } from './city-map'
import { routes, vendors, lights, distance } from './city-tours'
import { courts, type CityGame } from './city-game'
import { title, marker, chapter, paintMap, type Guide } from './city-atlas'
export const el = (id: string) => document.getElementById(id)!
function write(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value
}
let previousMap = -1,
  prevVersion = ''
let flowSerial = -1
const numbers = new Intl.NumberFormat('en-US')
function flowHud(game: CityGame, reduced: boolean) {
  const line = game.combo
  const node = el('flow')
  node.hidden = line.count < 2
  if (node.hidden) return false
  const settled = line.result > 0
  const level = line.count >= 12 ? 3 : line.count >= 8 ? 2 : line.count >= 4 ? 1 : 0
  node.dataset.level = String(level)
  node.classList.toggle('settled', settled)
  node.style.opacity = String(settled && !reduced ? Math.min(1, line.result * 4) : 1)
  if (flowSerial !== line.serial) {
    flowSerial = line.serial
    if (!reduced) {
      el('links').animate(
        [{ transform: 'scale(1.33) translateY(-2px)', color: '#fff' }, { transform: 'scale(1)' }],
        { duration: 225, easing: 'cubic-bezier(.15,.85,.33,1)' },
      )
      el('line').animate(
        [
          { transform: 'translateX(-9px)', opacity: 0.45 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 155 },
      )
    }
    write(el('links'), String(line.count))
    write(el('score'), numbers.format(line.score))
    write(el('line'), line.moves.slice(-2).join('  ›  '))
  }
  write(el('rank'), settled ? (line.record ? '新纪录' : '收招') : ['起势', '连环', '无间', '绝技'][level])
  write(el('gain'), settled ? '分' : '+' + numbers.format(line.gain))
  write(el('duelHits'), game.street.combo >= 2 ? '命中 × ' + game.street.combo : '')
  el('window').style.transform = 'scaleX(' + line.ratio + ')'
  return true
}
export function hud(game: CityGame, reduced: boolean, guide: Guide) {
  const { player: p, night: n, tech, spot, tours: t } = game,
    realm = Number(n)
  const pos = p.position
  document.body.classList.toggle('neon', n)
  write(el('attackName'), game.pursuit ? '追击' : !p.grounded ? '下劈' : tech ? '连射' : '挥剑')
  write(el('evadeName'), tech && p.grounded && !p.skimming && p.surface?.kind !== 'rail' ? '翻滚' : '冲刺')
  write(el('hero'), tech ? '岑七' : '陆舟')
  write(el('realm'), n ? '下城 · 霓安' : '上城 · 长安')
  el('health').style.transform = 'scaleX(' + game.fight.hp / 100 + ')'
  write(el('area'), game.district)
  write(el('wallet'), '灯芯 × ' + t.balance)
  const s = game.street,
    which = s.active,
    active = courts[which]
  const fighting = which === 0 ? !s.victory : which > 0 && !s.cleared.has(which)
  document.body.classList.toggle('engaged', fighting)
  document.body.classList.toggle('interacting', t.vendor >= 0 || (which === 0 && s.victory))
  const focus = guide.target(game),
    group = chapter(focus)
  const to = focus >= 0 ? marker(focus) : null
  const meters = to ? Math.round(distance(pos, to)) : 0
  const complete = t.lit.size === 4,
    pin = complete ? '四方灯明' : lights[t.target]?.names[realm] || ''
  const practice = s.practice && (which === 0 || focus === 3 || (focus < 0 && spot === 3))
  const story = practice
    ? '首领练习'
    : s.victory
      ? '守城成功'
      : s.bossReady
        ? '首领现身'
        : '守街 ' + s.cleared.size + ' / 3'
  const chief = game.fight.foes[0]
  const showBoss = which === 0 && s.bossReady && chief.hp > 0
  const pulse = showBoss && chief.surging
  const { cooldown, action } = game.skills
  // Keep the follow-up visible through a normal attack and a character
  // switch. Catch the first rising frame too, since hit-stop holds it.
  const lifted =
    fighting &&
    (p.grounded || game.pursuit) &&
    !pulse &&
    game.fight.pose.hurt < 0 &&
    p.dash < 0 &&
    p.roll < 0 &&
    game.fight.foes.some(
      (f) =>
        f.court === active &&
        f.hp > 0 &&
        f.velocity.y !== 0 &&
        (f.position.y > active.h + 0.1 || (f.velocity.y > 5 && f.position.y > active.h)) &&
        distance(pos, f.position) <= skillDefs.drop.range,
    )
  const finisher = lifted && !cooldown.drop && action?.kind !== 'drop'
  skillHud(game, reduced, finisher)
  el('boss').hidden = !showBoss
  if (showBoss) el('boss-health').style.transform = 'scaleX(' + Math.max(0, chief.hp / chief.maxHp) + ')'
  const canal =
    spot === 2 &&
    game.lens !== 'C' &&
    t.vendor < 0 &&
    Math.abs(pos.x + 12) < 1.35 &&
    pos.z < 17.5 &&
    pos.z > -9 &&
    group === 0 &&
    !fighting
  const caption = canal
    ? '水巷飞檐'
    : focus >= 0
      ? title(game, focus) + (meters > 2 ? '　' + meters + ' m' : '')
      : practice && s.victory
        ? '首领已击败'
        : s.victory
          ? '守城成功'
          : '四方灯明'
  write(
    el('bearing'),
    fighting
      ? showBoss
        ? (chief.enraged ? '破限 · ' : '首领 · ') + (n ? '零号机' : '镇门将')
        : active.names[realm]
      : caption,
  )
  write(
    el('elapsed'),
    practice
      ? s.victory
        ? 'R 再练一次'
        : '首领练习　' + chief.hp + ' / ' + chief.maxHp
      : canal
        ? '身法连招　·　R 重试'
        : fighting
          ? (showBoss
              ? '决战'
              : which === 0
                ? s.bossReady
                  ? '清理护卫'
                  : '切磋 · 第 ' + (game.round + 1) + ' 场'
                : '第 ' + s.wave + ' / 2 波') +
            '　' +
            (s.remaining ? '余 ' + s.remaining + ' 敌' : '已击破')
          : group === 2
            ? '寻灯 ' +
              t.lit.size +
              '/4' +
              (t.assisted ? '　漫游' : t.lit.size ? '　' + t.timer.toFixed(1) + ' 秒' : '')
            : group === 1
              ? '飞檐 ' + t.completed.size + ' / 5'
              : group === 3
                ? '城镇漫游'
                : focus < 0 && complete
                  ? '按 T 重新寻灯'
                  : story + '　·　P 选路线',
  )
  const version = [focus, n, game.serial, s.cleared.size, t.lit.size, which].join('-')
  const flowing = flowHud(game, reduced)
  el('chain').hidden = s.combo < 2 || flowing
  if (s.combo >= 2 && !flowing) {
    write(el('hits'), String(s.combo))
    write(el('special'), s.special)
    el('clock').style.transform = 'scaleX(' + s.comboTime / 2.1 + ')'
  }
  el('dash').style.opacity = p.cooldown > 0 ? '.45' : '1'
  el('shift').style.opacity = reduced ? '0' : String(game.flash * 0.92)
  el('callout').style.opacity = String(Math.min(1, Math.max(0, game.lifetime * 4)))
  write(el('callout').firstElementChild!, game.message)
  write(el('callout').lastElementChild!, game.subtitle)
  const chase = game.lens === 'C'
  const close = lights.findIndex((l) => distance(pos, l) < 10)
  const course = t.run >= 0 ? t.run : routes.findIndex((r) => distance(points[r.spot], pos) < 4)
  let goal = s.victory ? '城中漫游' : s.bossReady ? '回到城心，迎战首领' : '守住三条街'
  let hint = s.victory
    ? '回擂台按 F 再战　·　P 选飞檐或寻灯'
    : s.bossReady
      ? '从屋顶跃下，按 J 砸向敌群'
      : '穿过街口迎战，离开就能脱身　·　P 查看路线'
  let eyebrow = '城中漫游'
  if (group === 1 || group === 2 || group === 3) {
    goal = '前往' + title(game, focus)
    hint =
      group === 1
        ? '沿金色菱形连踏，避开地面'
        : group === 2
          ? '穿过光环点灯　·　按 T 重新计时'
          : '跟随小地图虚线抵达'
    eyebrow = group === 1 ? '飞檐' : group === 2 ? '寻灯' : '城镇'
  } else if (focus < 0 && complete) {
    goal = '四方灯明'
    eyebrow = t.assisted ? '漫游完成' : '用时 ' + t.timer.toFixed(1) + ' 秒'
    hint = '按 T 再跑一圈　·　P 切换玩法'
  }
  if (fighting) {
    eyebrow = which === 0 && !showBoss && !practice ? '城心切磋' : story
    const relay = game.fight.relayFrom
    const armed = game.fight.counterReady
    const interrupt =
      pulse && p.grounded && !cooldown.spin && distance(pos, chief.position) <= skillDefs.spin.range
    goal = pulse
      ? interrupt
        ? '按 L 打断蓄力'
        : '跃起躲开冲击波'
      : armed
        ? '按 J 闪身反击'
        : !p.grounded
          ? s.cutSpent
            ? '按 J 下劈'
            : 'L 空中横斩　·　J 下劈'
          : relay !== null
            ? relay === tech
              ? '按 Tab 切界合击'
              : '按 J 追击'
            : tech
              ? '按住 J 连射'
              : '靠近敌人，按住 J 连击'
    hint = pulse
      ? interrupt
        ? '挑飞后按住 J 追击'
        : '二段跳至高点按 J，或切界合击打断'
      : armed
        ? '抓住闪避后的空隙出招'
        : relay !== null
          ? '命中后换人接 J　·　击破可刷新冲刺'
          : tech
            ? 'WASD 瞄准　·　空格翻滚接 J 快射'
            : '挥剑中用 WASD 转向　·　空格接 J 突斩'
    if (action?.kind === 'drop' && !pulse) {
      goal = skillDefs.drop.names[+tech] + '　·　重砸'
      hint = '按住 J 接续普攻'
    } else if (finisher) {
      goal = '按 O 砸落敌人'
      hint = game.canPursue ? 'K 跃起追击　·　按住 J 连击' : '松开方向自动瞄准　·　WASD 手动转向'
    } else if (p.grounded && !pulse && !armed) {
      if (lifted && !cooldown.pierce && action?.kind !== 'pierce') {
        goal = '按 U 凌空追击'
        hint = '松开方向自动瞄准　·　WASD 手动转向'
      } else if (!cooldown.spin && (relay === null || (showBoss && relay === tech))) {
        if (showBoss) goal = tech ? '按住 J 连射' : '按住 J 连击'
        hint = !cooldown.drop
          ? '靠近按 L 挑飞　·　接 O 砸地'
          : !cooldown.pierce
            ? '靠近按 L 挑飞　·　接 U 贯穿'
            : '靠近按 L 挑飞　·　按住 J 追击'
      }
    }
    if (game.pursuit && !pulse && action?.kind !== 'drop') {
      goal =
        game.airHits >= 2
          ? !cooldown.drop
            ? 'O 凌空重砸'
            : 'L 空中横斩'
          : tech
            ? '按住 J 空中连射'
            : '按住 J 空中连斩'
      hint =
        game.airHits >= 2
          ? '空格脱身　·　落地继续普攻'
          : !cooldown.drop
            ? '第二击命中时按 O 重砸'
            : '按 L 横斩借力'
    }
    const rush = game.fight.foes.find(
      (f) => f.court === active && f.phase === 'windup' && (f.assassin || (f.enraged && f.halfAngle < 0.5)),
    )
    if (rush && !pulse && !game.pursuit && !action) {
      goal = (rush.assassin ? (n ? '潜行者' : '影刺客') : '首领') + ' · 突袭'
      hint = '横向移出红区　·　空格闪避后按 J 反击'
    }
    if (tech && p.roll >= 0 && !pulse && !armed) {
      goal = '翻滚快射'
      hint = '现在点 J，起身时射击'
    }
    if (s.cutLeft && !pulse) hint = '命中会借力升高，再按 Tab → J 追击'
    if (!s.remaining) {
      goal = practice ? '首领已击败' : which > 0 && s.wave === 2 ? '准备迎战第二波' : '准备下一击'
      hint = practice ? '按 R 再练一次' : '腾空后按 J 下劈　·　离开街口即可脱战'
    } else if (game.vaultTarget && !game.pursuit) {
      goal = tech ? 'K　反冲跃' : 'K　踏敌'
      hint = '借敌人再次腾空，接 J 下劈'
    } else if (p.flow === 'vault') {
      goal = '按 J 追击'
      hint = s.cutSpent ? '冲刺已刷新　·　空格可转向脱身' : 'L 空中横斩　·　空格可转向脱身'
    }
  } else if (practice) {
    eyebrow = '首领练习'
    goal = s.victory
      ? '首领已击败'
      : spot === 3 && distance(pos, points[3]) < 1.35 && !chase
        ? '按 W 走进擂台'
        : '进入擂台'
    hint = s.victory ? '按 R 再练一次' : 'L 挑飞 → K 跃起 → 按住 J → O 重砸'
  } else if (which === 0 && s.victory) {
    goal = 'F　再战三街'
    eyebrow = '守城成功　/　' + s.wins + ' 次'
    hint = '重开街战，保留灯芯和已购物品'
  } else if (focus >= 20 && focus <= 22 && meters < 12) {
    eyebrow = '街战　/　两波来袭'
    goal = focus === 21 ? '冲进敌群，先破远攻' : focus === 22 ? '跃起重击，破开甲壳' : '跃入北街，迎击双翼'
    hint =
      focus === 22 ? 'W 向前　·　二段跳至高点按 J 重击' : 'Shift + W 疾跑　·　空格接 J 突斩　·　离开街口脱战'
    if (chase || pos.z < to!.z || Math.abs(pos.x - to!.x) > 3) hint = '朝敌人冲刺，随即按 J 突斩'
    if (tech) {
      goal = '进入街口，试试脉冲手枪'
      hint = '靠近后按住 J 连射　·　空格翻滚接 J 快射'
    }
  } else if (t.vendor >= 0) {
    const i = t.vendor,
      shop = vendors[i]
    eyebrow = shop.names[realm] + '　/　灯芯 × ' + t.balance
    const info = t.shopInfo(realm)
    goal = 'F　' + info.use + info.goods
    hint = info.hint
  } else if (canal) {
    eyebrow = '水巷飞檐　/　连招练习'
    if (pos.z > 10.4 && p.grounded) {
      goal = 'Shift + W　掠水起跑'
      hint = '入水后按 K → 空格 → K，第二次按住 K'
    } else if (pos.z > 4.5) {
      goal = 'K → 空格 → K　空翻'
      hint = '第二次按住 K 滑翔，空中按 Tab 切界'
    } else if (pos.y < 3.8 && pos.z > -2.7) {
      goal = '贴墙连按三次 K'
      hint = '先松开 K，保持向前，沿客栈外墙登顶'
    } else {
      goal = '沿屋顶疾跑'
      hint = '跑过屋脊接 K 回身　·　R 重试'
    }
  } else if (spot === 23 && distance(pos, points[23]) < 2.3) {
    eyebrow = '身法'
    goal = tech ? '磁靴攀升' : '踏壁纵云'
    hint = 'W + 三次 K 登顶　·　Shift + W + D 起跳横跑'
  } else if (Math.abs(pos.x) < 3.6 && pos.z > 24.5 && pos.z < 44.2) {
    goal = game.protectedTunnel ? '穿过隧道' : '前往' + (n ? '长安' : '霓安')
    hint = game.protectedTunnel ? '按 W 进入街区' : '沿光带到达另一层，保留当前角色'
    if (!chase && !game.protectedTunnel)
      hint = pos.z > 40.64 ? '按 W 穿越南门，保留当前角色' : '按 S 穿越南门。从两侧绕行可去渡口'
    eyebrow = '两界隧道　/　' + (tech ? '岑七' : '陆舟')
  } else if (spot === 7 && distance(pos, points[7]) < 3) {
    goal = tech ? '脉冲起飞' : '踏鼓腾空'
    eyebrow = '东坊　/　' + game.tricks.size + ' 招已发现'
    hint = '按 W 踩上发光的鼓面，腾空后长按 K'
  } else if (spot === 6 && p.surface === ascentStart()) {
    goal = tech ? '轴旋跃迁' : '凌空回身'
    eyebrow = '屋脊　/　' + game.tricks.size + ' 招已发现'
    hint = 'Shift + W 掠过屋脊，接近檐边按 K 起跳'
  } else if (course >= 0) {
    const r = routes[course]
    goal = game.peak ? '飞檐成功' : r.names[realm] + ' · ' + r.path.at(-1)!.names[realm]
    eyebrow = '飞檐　/　' + game.places.size + ' 处连踏'
    hint = game.peak
      ? '首次通关获得一枚灯芯　·　P 选择下一条路线'
      : r.tip + '　·　连踏 ' + r.minimum + ' 处抵达终点'
    if (!game.peak && t.run === 0 && game.places.size > 1) hint = '临近檐边再二段跳，循金标登顶'
  } else if (p.grinding || (spot === 5 && distance(pos, points[5]) < 4)) {
    eyebrow = '轻身　/　' + game.tricks.size + ' 招已发现'
    goal = tech ? '磁轨滑行' : '踏索'
    hint = '沿' + (n ? '磁轨' : '绳索') + '滑行，接近末端按 K 起跳'
  } else if ((spot === 2 || Math.abs(pos.x) > 3) && pos.z > 9.5 && pos.z < 16.6 && !p.surface) {
    eyebrow = '水巷　/　' + game.tricks.size + ' 招已发现'
    goal = tech ? '喷射掠水' : '水上漂'
    hint = '按住 Shift 掠水，水面上按 K 腾空'
  } else if (close >= 0) {
    const l = lights[close],
      got = t.lit.has(close)
    goal = l.names[realm] + (got ? ' · 已点亮' : ' · ' + l.dir + '灯')
    hint = got
      ? complete
        ? '按 T 再来一圈'
        : '下一盏 · ' +
          pin +
          (t.owned.has(0)
            ? '　　可沿小地图虚线前往'
            : n
              ? '　　西区飞行器行可兑换侦察机'
              : '　　西市灵兽铺可兑换纸鹤')
      : '穿过地面的光环　·　上下城进度共享'
  } else if (group === 3 && focus === 17 && t.balance && !t.owned.has(0)) {
    hint = (n ? '飞行器行可兑换侦察机' : '灵兽铺可兑换纸鹤') + '　·　按 P 查看城镇'
  }
  if (p.traverse && !fighting) {
    goal = tech ? 'K 侧向反推' : 'K 回身蹬壁'
    hint = '再按 K 蹬离墙面　·　可接空格冲刺'
  } else if (p.lamp && !fighting) {
    goal = tech ? 'K 磁灯弹射' : 'K 踏灯摘月'
    hint = '借力腾空　·　按住前进登上屋顶'
  }
  write(el('goal'), goal)
  write(el('hint'), hint)
  write(el('eyebrow'), eyebrow)
  if (game.time - previousMap > 0.06 || version !== prevVersion) {
    paintMap(el('radar') as HTMLCanvasElement, game, focus)
    prevVersion = version
    previousMap = game.time
  }
}
function ascentStart() {
  return routes[0].path[2]
}
