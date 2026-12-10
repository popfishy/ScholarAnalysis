# 机器人中的安全学习

Brunke 等，*Safe Learning in Robotics: From Learning-Based Control to Safe Reinforcement Learning*。译稿和笔记以 [2021-12-06 的 arXiv v2](https://arxiv.org/abs/2108.06266v2) 为准；[正式期刊版](https://doi.org/10.1146/annurev-control-042920-020211) 为 2022 年出版。

- [中文全文与原图（仅本机）](inbox/01-main-paper/translation/translation.zh.md)：原图在译稿同级的 `files/figures/`；移动或复制时请保留相对目录结构。图中文字和文末书目保留原文。原始 PDF 不在公开区。

从项目根目录构建和预览本地版：

```powershell
$env:SCHOLAR_LOCAL_TRANSLATIONS = '1'
node tools/build-site.mjs
node tools/serve.mjs
```

在浏览器打开 `http://127.0.0.1:4173/ScholarAnalysis/papers/2021-Safe-Learning-in-Robotics/translation/`。默认公开构建不读取、不复制全文译稿及原图，论文目录仅链接到 arXiv 原文。不要将 `tmp/dist-local` 上传到 GitHub Pages。恢复默认构建前在 PowerShell 执行 `Remove-Item Env:SCHOLAR_LOCAL_TRANSLATIONS`。
