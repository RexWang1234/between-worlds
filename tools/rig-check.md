# 在接入游戏前验证角色动作

在项目目录安装锁定依赖后，运行以下命令。使用 Vite 所需的 Node 版本即可。检查时无需联网、浏览器或 Blender。

```sh
node tools/rig-check.mjs
node tools/rig-check.mjs output/rig-check/leg.glb Walk Run
```

第一条生成原创双骨骼腿部测试模型，写入 `output/rig-check/leg.glb` 并重新加载。第二条直接读取文件。换用自己的模型时，将路径和两个动作名改成实际值。动作名缺省为 `Walk` 和 `Run`，忽略大小写。

工具用 Three.js 的 GLTFLoader 和 AnimationMixer 在八个相同步态相位对齐两段不同时长的动作，采样蒙皮后的顶点。两段动作都要改变顶点位置，等权混合也要产生独立的中间姿态。自带模型还会核实四分之一周期的膝关节弯曲角，预期为 0.8 弧度。输出中 peak 表示各动作相对起始姿态的最大单轴位移，blendDelta 用于检测中间姿态与两端的差异，单位均为模型局部坐标单位。失败时进程返回非零状态。

正式模型建议导出为内嵌缓冲、未压缩的 GLB，骨骼蒙皮网格和两段原地动作放在同一文件。优先使用脚底为原点、Y 轴朝上、前方为 +Z、身高约 1.8 米的资产，让人物朝向和尺寸与原型一致。动作循环从同一只脚落地开始，以便共享步态相位。导入后仍需在游戏内检验比例、脚底滑动、衣服穿插和步幅。

这项检查只验证本地文件里的骨骼运动与混合。它不加载材质贴图，也不检验渲染性能、骨骼重定向或正式美术质量。游戏加载 public/actors/courier.glb 与 public/actors/swordsman.glb。双骨骼测试模型不会被打包。

## 当前角色

运行 npm run actor 可以重新导出两个角色。build-courier.mjs 将几何合并为夹克与发光电路两个蒙皮网格，腰部、袖口和手腕过渡处使用混合权重，机械件随骨骼刚性转动。retarget.mjs 将两段动捕转换成原地循环。游戏根据位移计算相位，采样 Walk 和 Run，通过腕肘、肩膀、头部、骨盆和膝盖方向带入演员的运动。人物脚底和蹬地高度由实时运动控制器约束。

替换模型时需匹配 src/courier-rig.ts 的关节名称、层级与绑定姿态，或修改 src/courier.ts 的适配。仅通过通用 GLB 检查不能保证兼容。tools/swordsman-check.mjs 另外检查长袍剑客的衣摆与大腿间距。实机中还需观察转身和出剑时的穿插。

## 后续美术制作

在 [Blender 的 glTF 导出设置](https://docs.blender.org/manual/en/5.1/addons/import_export/scene_gltf2.html)里按 Action 导出独立动作，检查 Walk、Run 两段能否读回，再用 [Three.js 动画系统](https://threejs.org/manual/pages/animation-system.html)按脚步相位混合。若用 [Mixamo 自动绑定](https://helpx.adobe.com/creative-cloud/help/mixamo-rigging-animation.html)加快验证，可以先导出 FBX，绑定后回到 Blender 校正比例与权重。此次未上传角色或引入外部模型。
