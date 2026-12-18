# 两位主角的走跑素材

原始动作来自 [Carnegie Mellon University Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/)，BVH 由 Bruce Hahne 转换。使用说明见[转换版 README 的 Usage Rights 章节](https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/READMEFIRST.txt)。感谢 [una-dinosauria 的数据镜像](https://github.com/una-dinosauria/cmu-mocap)。

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

| 数据 | 帧区间（从 0 计数） | 处理 |
| --- | --- | --- |
| [02_01.bvh](https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/002/02_01.bvh) | 137 至 269 | 行走，以左脚落地为起点 |
| [09_01.bvh](https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/009/09_01.bvh) | 43 至 131 | 跑步，偏移半周期与行走对齐 |

原始数据为每秒 120 帧。跳过第 0 帧校准姿势，去掉沿路径的位移，将循环首尾误差分摊到整段，再换算到角色的关节坐标。每段动作以 64 个间隔重新采样并闭环。游戏只加载生成的 GLB，原始 BVH 用于本地重新构建。模型、服装、步态控制和实时布料为本项目制作。
