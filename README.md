# DeiAn · 대안 · 大安 — raindowstudio.com

个人博客 + Raindow Studio 主页。Vite + React 19 + TypeScript + Tailwind v4，Netlify 托管（免费方案）。
设计与架构说明见 [docs/architecture.md](docs/architecture.md)，需求见 [docs/redesign-requirements.md](docs/redesign-requirements.md)。

## 常用命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 本地开发 http://localhost:3000 （草稿文章也会显示） |
| `npm run photos` | 处理照片（新增/更新图片后运行，见下文） |
| `npm test` | 单元测试 |
| `npm run build` | 生产构建（YouTube → 类型检查 → 构建 → SEO/RSS/sitemap → 校验） |
| `npm run build:preview` | 同上，但包含草稿文章 |

> Windows 上如果 `npm test` 报 `Cannot read properties of undefined (reading 'config')`，是终端路径盘符为小写 `c:` 导致的，换成 `C:\` 路径下运行即可。

## 写一篇文章

1. 新建文件夹 `content/posts/<slug>/`（slug 只能用小写英文、数字和 `-`，它就是网址 `/blog/<slug>`）。
2. 写 `ko.md`（主语言，必须有 `date`），可选 `en.md`、`zh.md`。读者语言没有对应版本时会按 ko → en → zh 回退。

```md
---
title: 글 제목
summary: 목록과 공유 미리보기에 쓰이는 한두 문장
date: 2026-12-03
category: dev        # dev | photo | life
tags: [Unity, Android]
cover: cover-photo   # 可选，content/media/posts/<slug>.json 里的图片 key
draft: true          # 可选，生产环境隐藏
---

正文 Markdown。图片：![설명](cafe-3 "图注")

:::gallery
![](cafe-1) ![](cafe-2)
:::

:::note[안내]
提示框（还有 :::warn）
:::

::video[图注]{src=ad poster=shot-1}
```

   视频文件放在 `public/video/<slug>/ad.mp4`，`poster` 写该文章图片集合里一张截图的 key。

3. 文章里用到的图片放进 `media.config.ts` 中对应的 `posts/<slug>` 集合目录，再运行 `npm run photos`。

## 添加照片（图库）

照片目录在 `media.config.ts` 的 `PHOTO_DIR`（目前是 `C:/Users/DeiAnzen/Downloads/photo`，`Cafe*` 除外）。
放入新照片 → `npm run photos` → 提交 `content/media/` 和 `public/media/` 的变更。
- 会生成 480/960/1600 宽的 WebP、模糊占位图和主色；**不会读取 GPS**。
- 想加图注、隐藏或置顶：直接编辑 `content/media/gallery.json` 里对应条目的 `caption` / `hidden` / `featured`，重新运行不会覆盖。

## 其他配置

- 个人信息、社交账号、游戏、Now 列表：`content/site.ts`
- 界面文字：`src/i18n/{ko,en,zh}.ts`
- 访问统计：在 `content/site.ts` 填 `analytics.goatcounter`（GoatCounter 站点代码），留空则不加载任何统计脚本。
- YouTube 最新视频：构建时自动抓取；`netlify/functions/daily-rebuild.mts` 每天 09:00 (KST) 触发一次构建，需要在 Netlify 设置环境变量 `BUILD_HOOK_URL`。

## 必须保留的地址

Google Play 引用了这些页面，`scripts/verify-dist.ts` 会在构建时检查：
`/privacy-policy/TrapIt.html`、`/privacy-policy/LoveMeLoveMyHair.html`、`/support/TrapIt/delete-account.html`
