# 两界 · 凌空逐影　发布预告

成片总长 28.8 秒。1920 × 1080，横版，30 fps，立体声 48 kHz。音乐《River of Light》为本片原创，150 BPM，每小节 48 帧。所有乐器和拟音均通过合成器生成。没有旁白。

- [高画质版](../../output/Between-Worlds-Launch.mp4) 适合发布和归档。
- [网页播放版](../../output/Between-Worlds-Web.mp4) 压低峰值码率，保留 1080p。
- [横版封面](../../output/Between-Worlds-Key-Art.jpg) 与 [音乐分轨](../../output/launch/score.wav)。

| 时间（秒） | 镜头 | 来源 |
| --- | --- | --- |
| 0–3.2 | 剑鞘特写，环绕陆舟，拉远至长安街 | 引擎电影镜头 |
| 3.2–6.4 | 桥上切换为霓安，岑七冲刺开枪 | 两次同轨渲染，斜向划像，低机位跟移 |
| 6.4–12.8 | 借灯上房，翻身跨界，踏水起跳，切界推进 | 两条实机路线 |
| 12.8–16 | 磁靴蹬墙，反推，西津桥街战 | 两段实机 |
| 16–19.2 | 首领压近，陆舟奔向擂台 | 引擎电影镜头 |
| 19.2–25.6 | 挑飞、空中追击、重砸、换人射击、击破 | 首领练习里的连续一次战斗，8 连招，9 次命中 |
| 25.6–28.8 | 双人背像、书法标题、即刻入界 | 双机位合成 |

## 复剪与复现

从项目根目录运行。依赖项目的 Node 环境、浏览器 3D 加速、Python 3、FFmpeg（含 libx264）和 C++17。中文字使用 macOS 宋体、苹方。书法标题由 wordmark.js 的笔触生成。导出会覆盖同名输出，修改前可先另存已选的版本。

仓库包含成片、封面及原声。逐帧画面和拟音缓存保存在制作电脑上。新克隆后如需复剪，先运行 `npm ci` 和下列命令生成音源，再按下方步骤渲染画面。已有帧序列和拟音时，调整 `mix.py` 中的帧号与增益后运行 `sh tools/launch/encode.sh` 即可重新混音导出。

```sh
mkdir -p output/launch
clang++ -O3 -std=c++17 tools/launch/score.cpp -o output/launch/score-render
output/launch/score-render output/launch/score.wav
node tools/launch/foley.mjs
```

需要更换画面时，运行 `node tools/launch/serve.mjs` 打开临时本机渲染服务。它只在这个服务里接入镜头和帧输出，不改变正常游戏页面。浏览器视口设为 1920 × 1080，保持标签页在前台。依次在各页开发者控制台执行下列命令。

1. [拍摄页](http://127.0.0.1:5238/tools/launch/) 执行 `await window.film()` 生成全部原镜头，或用 `await window.film("roofs duel")` 重拍指定镜头。每个镜头的 JSON 保存动作事件与命中帧。预览参数会跳帧，正式拍摄请省略第二参数。
2. [合成页](http://127.0.0.1:5238/tools/launch/cut.html) 执行 `await window.poster(); await window.edit()` 生成封面和 864 帧。可用 `await window.edit([95, 253, 744, 824])` 检查指定帧。英文片名、出场字卡、切界划像和连击计数在 edit.js 中调整。
3. 在终端运行 `sh tools/launch/encode.sh` 输出两个播放版本。关闭临时服务即可。

shots.js 以 120 Hz 向 CityGame 输入方向和按键。实机段隐藏常驻界面，保留打击特效和伤害数字，使用节奏变速、调色与近景构图。片中连击计数取自本次战斗日志。
