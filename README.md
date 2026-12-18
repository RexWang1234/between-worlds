# 两界 · 凌空逐影

[![两界 · 凌空逐影](output/Between-Worlds-Key-Art.jpg)](output/Between-Worlds-Web.mp4)

[发布预告 · 28.8 秒](output/Between-Worlds-Web.mp4) · [高清原片](output/Between-Worlds-Launch.mp4) · [原创配乐](output/launch/score.wav) · [镜头与制作说明](tools/launch/README.md)

## 试玩双城

在长安借檐起跳，空中按 Tab 切换到霓安，接上岑七的喷射推进。使用 Node.js 22.18 或更新版本，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev -- --port 5179
```

打开[双城街坊](http://127.0.0.1:5179/city.html)。WASD 移动，按住 Shift 奔跑，K 跳跃，J 攻击。离线游玩可运行 `npm run offline` 后打开 `output/City.html`。仓库保留发布预告、封面和配乐，下文提到的旧版压缩包、练习视频和测试截图仅在原制作电脑上保留。

[首领练习 · 陆舟](http://127.0.0.1:5179/city.html?practice=boss) · [首领练习 · 岑七](http://127.0.0.1:5179/city.html?practice=boss&realm=neon) · [身法与路线](CITY.md)

<details>
<summary>本机制作档案</summary>

[凌空逐影实机连招](output/Shadow-Combo.mp4) · [离线包](output/Between-Worlds-City.zip) · [上一版 · 追风落星](output/Between-Worlds-Star.zip)

</details>

按 P → 身法谱 → 首领练习。按住 Shift + W 跑到首领跟前，松开方向。练习中按 R 重置首领。

- **空中连招**　L 挑飞 → K 跃起 → 按住 J 打两击 → 第二击命中时按 O 砸落。普通起跳后按 J 仍是下劈。
- **换人补枪**　陆舟按 L 挑飞 → Tab 切岑七 → 留在地面按住 J 点射 → U 贯穿。也可直接连按 L → U → O。
- **街战**　从[东津桥](http://127.0.0.1:5179/city.html)或[霓安北街](http://127.0.0.1:5179/city.html?realm=neon&spot=20)开始。刺客突袭时向侧面按空格闪避，接 J 反击。守住三街后回城心挑战首领，半血进入「破限」二阶段，留意直线突袭和圆形冲击波。
- **借灯上房**　从[长安灵兽铺](http://127.0.0.1:5179/city.html?spot=17)或[霓安飞行器行](http://127.0.0.1:5179/city.html?spot=17&realm=neon)按住 W，点 K 起跳，靠近双箭头灯牌再点 K。
- **蹬墙横行**　从[霓安武装工坊](http://127.0.0.1:5179/city.html?spot=23&realm=neon)按住 Shift + W + D，点 K 起跳，约半秒后贴墙再点 K。
- **[水巷飞檐](http://127.0.0.1:5179/city.html?spot=2)**　按住 Shift + W 掠水，接 K → 空格 → K，按住第二次 K，空中按 Tab 切界滑翔。过河后松开 K，贴墙连按三次 K 登楼。

按 P 选路，H 切换精简界面。挥剑时可用方向键转身，岑七可练[翻滚快射](http://127.0.0.1:5179/city.html?realm=neon&spot=21)。按 I 定格，英文句号键逐帧前进，也可看[动作慢放](output/Blade-and-Pulse.mp4)。商铺按 X 换款、F 装备。分数和装扮仅在本次打开的页面有效。

**v0.9 · 飞檐挑战**　[直接试玩](http://127.0.0.1:5179/run.html) · [计划、操作与验证](ARCADE.md) · [离线版](output/Between-Worlds-v0.9.zip)

解压后打开 `Flight.html`，或从剧情右上角进入「飞檐挑战」。先按 Shift + D 疾跑，K 起跳，空中再按一次 K。空格冲刺，Tab 切界，J 连斩或下劈。P 选择挑战，R 重开，Esc 暂停。剧情漫游和挑战的键位与纪录分别管理。

## 剧情漫游 · 第十三盏灯

**v0.5.1 · 两个时代，一条长街。** 守桥的陆舟和送件的岑七相隔六百年。一个人能让水车转动，另一个人能把这股电接进停摆的城市。开场等云散，沿桥往左上方听敲击。按 M 可以听到两短一长。

[路线与下一轮计划，后半段含剧透](WORLD.md)　·　[离线包](output/Between-Worlds-v0.5.1.zip)　·　[保留的 v0.3 桥面](output/Between-Worlds-v0.3.html)

### 试玩剧情

用近期版本的 Chrome 或 Edge 打开 [独立 HTML](output/Between-Worlds.html)。如果本地文件受浏览器限制，可从这个目录启动开发服务器。建议用横屏。

```sh
npm ci
npm run dev -- --port 5179
```

访问 [试玩页](http://127.0.0.1:5179/)。默认优先使用 WebGPU，[兼容模式](http://127.0.0.1:5179/?webgl) 强制使用 WebGL 2。

| 操作 | 功能 |
| --- | --- |
| WASD 或方向键 | 按画面方向行走，可组合斜走 |
| 按住 Shift + 方向 | 奔跑。松开 Shift 后回到原来的速度 |
| C 或触屏上的缓步 | 切换缓步和正常行走 |
| F2 或右上角的跑步图标 | 边走边调姿势、步幅和速度，观察骨骼、碰撞体和双脚着地 |
| 点按地面或按住拖动 | 走向指定位置。点路标会绕过商贩和设施并自动互动，遇敌会停止 |
| E | 靠近路标互动。桥上空地开始或退出试炼。副本战斗中为撤退 |
| J 或按住 J | 单击挥剑，连续出招为横斩、回锋、破势 |
| 空格 | 朝行进方向闪避，无方向时沿朝向闪避 |
| Q / B | 用药 / 打开行囊。试炼独立结算，不消耗物资 |
| P / N | 打开地图 / 重读手记。地图可回访到过的地方，也可查看通往陌生地点的路线 |
| Tab 或画面下方的切换按钮 | 切换角色和世界，保留行走方向和步伐 |
| Esc 或右上角的滑杆按钮 | 调整镜头倍率、城镇与野外俯角（35° 至 55°）、风力、云海浓度和动态效果 |
| M / F / H | 开关声音、全屏、隐藏或恢复界面 |
| R | 回到起点和初始设置，保留收藏、行囊、等级和剧情 |

「收藏此刻」将世界、位置、朝向和画面设置保存在当前浏览器的本地存储中。每次收藏会替换上一条。打开设置，选择「回到收藏的位置」即可恢复。不同网址或文件的收藏可能相互独立。

## 战斗和经营

- 先用云上渡的两轮试炼熟悉节奏。第一刀必须命中，随后切换角色，在 1.25 秒内命中的下一刀增伤 50%。冲刺能脱离野外交锋。副本内按 E 撤退。
- 五个野外区域共 15 组巡逻队。蛾贴近突袭，甲虫正面横扫，引魂灯交替使用远程攻击和近身脉冲。伏龙殿依次迎战玄岩甲、引魂灯和蚀月蛾后。战斗中留意脚下的红色范围，看到首领蓄力时及时闪避。
- 野外和副本按整组胜利结算，重新进入区域会刷新巡逻队。每击败四名敌人升一级并额外增加一点攻击，上限七级。两人共用等级、气血、装备与材料。三件战斗装备可升至三阶。按 B 查看和装卸。
- 每瓶药回复 40 点，客栈可花 10 铜钱休息，并按 3、6、9 碎晶循环交付三类委托。各区宝箱只能领一次。白狐在未来变为飞行器。喷火鞋只能在未来购买，非战斗时悬浮，仍遵守地面边界。
- 本机浏览器保存已发现的地点、主线、等级、交易和委托。刷新后从桥出发。要恢复精确位置请用场景收藏。行囊中的重置只清理物品、货币与委托。隐私浏览、文件地址和不同端口可能不共享存档。

[长街](http://127.0.0.1:5179/?area=market)　·　[未来的长街](http://127.0.0.1:5179/?realm=neon&area=market)　·　[桥上试炼](http://127.0.0.1:5179/?trial)

## 未来角色的动作对照

[霓虹渡试玩](http://127.0.0.1:5179/?realm=neon) · [两版同步慢放](http://127.0.0.1:5179/study.html?compare&hip&rate=0.25) · [暂停在蹬地时刻](http://127.0.0.1:5179/study.html?compare&hip&pose=0.268)

F2 面板的「动捕强度」影响两位角色。默认 86% 控制整体混合量，实际权重按关节、速度和起停状态变化。设为 0% 时，新模型只跟随程序动作。「慢放对照」会把当前强度带到观察页。两侧使用同一版服装，左侧按 v0.2 的程序动作驱动独立部件，右侧用 v0.3 的蒙皮和动捕混合。两者共享脚步、速度和镜头。

观察页支持拖动旋转、空格播放或暂停、左右键逐步检查、C 切换对照。按「收步」看减速过程，按「起步」继续。网页地址会保存选定的步态、视角和暂停相位。离线可用[动作观察页](output/Courier-Study.html)。两个独立 HTML 保存在同一目录时可以互相跳转。最初的[程序动画版](output/Between-Worlds-v0.2.html)仍可单独运行。

## 人物与步伐

在桥中央按 Tab，朝左上方按 W + A，按住 Shift 再松开。默认缓步 1.30、行走 2.65、奔跑 4.80 米/秒。保持方向键时，松开 Shift 会减速。直接松开方向键时，人物会收步并保留领先脚。两位主角的肩膀、摆臂和服装分别调整，共用步态相位。

v0.2 跑姿记录　[观看 0.25 倍速对照视频](output/Run-Comparison.mp4)。黄色圆点标出髋部，4.7 秒左右松开方向键。

查看[未来角色侧面跑姿对照](output/playwright/run-comparison.png)。上下两排取自v0.2 髋部调整前后相同的跑步时刻，第四列能看到前膝和后腿的位置变化。需要对比最初的桥面原型时可打开 [v0.1](output/Between-Worlds-v0.1.html)。

打开 F2 调低「身体前倾」再逐渐加回，观察上身倾斜和髋部前移各自的作用。面板的左右脚指示在落地时点亮。勾选「脚底接触」后，绿色表示着地，橙色表示离地。关闭面板会隐藏辅助线。「保存预设」会替换本机同网址的动作预设。「恢复默认」不删除已保存的预设，随时可以「读取预设」。场景收藏与动作预设独立。

## 画面对照

在桥中间停下，镜头保持 1.03 倍，将云海浓度从 90% 调低到 14%。观察视线何时从剑客身上移到右上角的城市，再按 Tab。这个参数用来判断开场应向玩家透露多少信息。

## 制作范围

八个区域各有古今两套场景。东门、长街和西埠连续可走，城外分区加载。云上渡保留原有透视构图。城镇、野外与伏龙殿改用 47° 正交俯视镜头，结合预绘环境和实时三维物件。长街偏转 22°，野外和伏龙殿偏转 12°。移动沿屏幕方向，点击投向地面。「收藏此刻」会保存俯角和倍率。两个角色、武器、敌人、居民、伙伴、宝箱、路标、水车、街灯和部分门楼为三维模型。建筑主体、商铺内部与远景为预绘，店铺在街面交易。主要设施、通路边缘使用 Rapier 碰撞，行人与小型装饰可穿行。

- `src/world.ts` 是道路、地点、商户与巡逻队的位置表。`src/walk.ts` 处理点击路标的绕行。`src/atlas.ts` 根据实际出口连接地图。
- `src/journey.ts` 保存剧情和世界状态，`src/exploration.ts` 处理互动与战斗结果，`src/chronicle.ts` 展示手记，`src/market.ts` 管理交易、经验与装备。
- `src/combat.ts` 计算伤害、命中、连击和敌人招式。`src/weapons.ts`、`src/impact.ts` 和 `src/sentinel.ts` 负责呈现。
- `src/waterworks.ts`、`src/homecoming.ts`、`src/street.ts` 将水流、灯网、钟声和结局状态反映到城中。
- `src/bridge.ts` 校准相机、搭建桥、计算碰撞并用 TSL 绘制云雾和扩散转场。
- `src/locomotion.ts` 管理变速、转身、双脚支撑与跨步。`src/lab.ts` 与 `src/diagnostics.ts` 负责调节和显示。
- `src/heroes.ts` 创建可动人物、双腿逆向运动学、衣摆与飘带。
- `src/scene.ts` 和 `src/weather.ts` 管理 Three.js 渲染、阴影与天气。渲染只读取传入的场景状态。
- `src/sound.ts` 使用 Web Audio 实时合成环境音、切换音和脚步声，默认静音。
- `src/main.ts` 管理输入、界面、收藏和帧循环。
- `npm run build` 执行类型检查并生成网站目录 `dist/`。`npm run offline` 还会把脚本、样式和图片打包进 `output/Between-Worlds.html`。

v0.1 场景记录　[古桥预览](output/playwright/jade.png) · [霓虹渡预览](output/playwright/neon.png)

## 回归检查

普通试玩直接使用随附的 GLB。建议用 Node 22.18 或更新版本按以下顺序重新导出、验证和打包。检查覆盖三个帧率的移动和碰撞、两套动作的蹬地与收步、蒙皮顶点运动和混合、四档帧率的战斗、交易与等级、141 条路标路径、出入口与结局存档。

```sh
npm run actor
npm test
npm run offline
```

[骨骼动画与 GLB 验证说明](tools/rig-check.md) · [动作素材来源和致谢](tools/motion/README.md)。

## 场景图来源

新增十八幅环境贴图的设计提示记录在 [scene-prompts.json](tools/scene-prompts.json)。古今两版按同一地面范围绘制，运行时套用同一份位置表。新增图片以 JPEG 收录于 [public/art](public/art)。

原有两幅桥面投影贴图由内置 imagegen 根据本次《两界》原创场景概念图制作。以下为实际使用的提示词。人物、阴影、粒子和切换特效在运行时另行绘制。

### [public/art/jade.png](public/art/jade.png)

> Precise inpainting task. Output the exact same wide 1672 by 941 game environment background, landscape 16:9, edge-to-edge. REMOVE ONLY THE ONE SMALL HUMAN in the middle of the bridge including his white trailing scarf, sword and the entire long cast shadow of the man stretching across the boards down to the lower right. Heal that tiny area seamlessly with the same illuminated golden wooden planks of the empty path, exact same perspective. The bridge must be completely empty, nobody anywhere. Preserve EVERYTHING else precisely, pixel aligned to the original. Do not recompose or zoom, preserve the positions of all posts and railings in the exact same pixel positions. Preserve the exact colors and fine detail including the city, lights, mist, gate, water and surroundings. NO new objects. No writing or graphics.

### [public/art/neon.png](public/art/neon.png)

> Precise inpainting task. Output the exact same wide 1672 by 941 game environment background, landscape 16:9, edge-to-edge. REMOVE ONLY THE ONE SMALL HUMAN in the middle of the bridge including her luminous cyan ribbon and shadow on metal. Heal that tiny area seamlessly with the same illuminated rain-wet steel plates and reflected amber lights of the empty path, exact same perspective. The bridge must be completely empty, nobody anywhere. Preserve EVERYTHING else precisely, pixel aligned to the original. Do not recompose or zoom, preserve the positions of all posts and railings in the exact same pixel positions. Preserve the exact colors and fine detail including the city, lights, mist, gate, water and surroundings. NO new objects. No writing or graphics.
