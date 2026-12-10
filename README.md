# ScholarAnalysis

一个面向长期维护的论文解析与 GitHub Pages 发布项目。每篇重要论文都有独立目录，原论文、补充材料、视频、数据、分析稿和公开网页资源彼此分区。

## 在线论文目录

**[打开 ScholarAnalysis 论文目录](https://popfishy.github.io/ScholarAnalysis/)**

- [SuperMimic：用一个可微世界模型扩展人形机器人全身控制](https://popfishy.github.io/ScholarAnalysis/papers/2026-SuperMimic/)
- [基于感觉运动策略的精确高动态飞行机动](https://popfishy.github.io/ScholarAnalysis/papers/2026-Precise-Aggressive-Aerial-Maneuvers/)
- [多飞行机器人协同实现缆绳悬吊载荷的安全敏捷运输](https://popfishy.github.io/ScholarAnalysis/papers/2025-Safe-and-Agile-Cable-Suspended-Transportation/)
- [GCBF+：用于分布式多智能体安全控制的神经图控制障碍函数框架](https://popfishy.github.io/ScholarAnalysis/papers/2025-GCBF-Plus/)
- [机器人中的安全学习：从基于学习的控制到安全强化学习](https://popfishy.github.io/ScholarAnalysis/papers/2021-Safe-Learning-in-Robotics/)

## 项目来源

本项目经原作者授权，基于 [Lijinzh/ScholarAnalysis](https://github.com/Lijinzh/ScholarAnalysis) 改编。感谢原作者提供项目框架。

## 论文材料投递

先用下方命令创建一篇论文的目录，再把材料放入该论文的 `papers/<slug>/inbox/`：

- `01-main-paper/`：论文正文 PDF
- `02-supplementary/`：补充 PDF、附录、说明文档
- `03-videos/`：Movie S1、Movie S2 等原始视频或压缩包
- `04-data/`：数据文件、代码、表格、压缩包
- `05-notes/`：你的问题、截图、想法和其他线索

`inbox/` 默认不会被 Git 提交。待完成版权、隐私、体积和视频编码检查后，适合公开的副本才会进入 `publish/`，供 github.io 页面读取。

## 常用命令

```powershell
pnpm install --frozen-lockfile
pnpm verify
pnpm dev
```

新建下一篇论文：

```powershell
node tools/new-paper.mjs 2026-Full-paper-title
```

完整规范见 [docs/PROJECT_STANDARD.md](docs/PROJECT_STANDARD.md)，视频要求见 [docs/VIDEO_PLAYBACK.md](docs/VIDEO_PLAYBACK.md)。
