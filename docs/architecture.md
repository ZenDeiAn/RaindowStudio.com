# DeiAn 个人网站（raindowstudio.com）改版 · 架构设计

> 状态：设计稿，待确认 · 2026-12-03
> 依据：[redesign-requirements.md](redesign-requirements.md)（需求 D1–D9、FR-1–FR-8、NFR-1–NFR-7）
> 下一步：你确认本文件 → `/sc:implement` 按第 12 节的阶段实施

---

## 1. 设计原则

1. **不需要服务器，不产生费用**：纯静态网站。所有"动态"内容（文章列表、相册、搜索索引、RSS）都在**构建时**生成；小工具的数据只存在访客自己的浏览器里。
2. **新增内容不改代码**：写文章 = 新建 `.md` 文件；加照片 = 放进照片文件夹后跑一条命令。
3. **大的处理在本地做，Netlify 只负责打包**：照片压缩在本机完成，生成的结果提交进仓库。Netlify 构建保持在 1 分钟左右，免费额度（每月 300 分钟）绰绰有余。
4. **旧链接不坏**：Google Play 要求的三个页面地址保持不变；旧的 `/#/blog/1` 链接会自动跳到新地址。
5. **每个阶段都能单独上线**：先发一个预览网址（draft 链接）给你看，你确认后再推送到正式站。

---

## 2. 系统总览

```mermaid
flowchart LR
  subgraph Local["本机（你 / Claude）"]
    PH["照片文件夹<br/>Downloads/photo"] -->|npm run photos| MS["scripts/media.ts<br/>sharp: 缩放·WebP·去 EXIF·LQIP"]
    AV["media-src/avatar"] --> MS
    MS --> MJ["content/media/*.json<br/>（照片清单）"]
    MS --> PM["public/media/**.webp"]
    MD["content/posts/&lt;slug&gt;/ko|en|zh.md"]
    CFG["content/site.ts<br/>名字·社交·近况·游戏"]
  end

  subgraph Repo["GitHub · main"]
    MJ & PM & MD & CFG & SRC["src/** React 应用"]
  end

  Repo -->|push 触发| NB

  subgraph Netlify["Netlify（免费版）"]
    NB["npm run build<br/>vite build → postbuild → verify-dist"] --> DIST["dist/ 静态文件"]
    DIST --> CDN["CDN · raindowstudio.com"]
  end

  CDN --> V["访客浏览器<br/>React SPA + localStorage"]
  V -. 可选 · 免费 .-> GC["GoatCounter<br/>访问统计 / 阅读量"]
```

| 层 | 技术 | 说明 |
|---|---|---|
| 框架 | React 19 + TypeScript + Vite 6 | 沿用现有技术栈 |
| 路由 | react-router 7 · `createBrowserRouter` + 按路由懒加载 | 从 HashRouter 改为干净的网址 |
| 样式 | Tailwind v4（构建时生成，`@tailwindcss/vite`）+ CSS 变量设计令牌 | 去掉 CDN 版 Tailwind（开发用途，约 300KB JS） |
| 动画 | framer-motion（`LazyMotion` + `m` 组件按需加载）+ CSS | 尊重系统的"减少动态效果"设置 |
| 内容 | 自写 Vite 插件：Markdown → HTML 在**构建时**完成（remark/rehype + Shiki 代码高亮） | 访客浏览器里不运行 Markdown 解析器 |
| 图片 | sharp + exifr，在本机脚本中处理 | Netlify 上不装 sharp |
| 搜索 | MiniSearch + 自定义中日韩二元分词，构建时生成索引 | 打开搜索时才加载索引 |
| 字体 | 自托管：Space Grotesk + JetBrains Mono（拉丁字母）、Pretendard 动态子集（韩文）、中文用系统字体 | 不调用 Google Fonts；中文不下载几 MB 的字体 |
| 托管 | Netlify 免费版，配置全部写在 `netlify.toml` | 你不需要登录 Netlify 后台 |

---

## 3. 目录结构

```
/
├─ content/                    ← 你会碰的只有这里（以及照片文件夹）
│  ├─ site.ts                  名字、简介、社交账号、近况、游戏列表（带类型检查）
│  ├─ albums.ts                相册名称（三种语言）与排序（可选）
│  ├─ posts/
│  │  ├─ trap-it/              一篇文章 = 一个文件夹，文件夹名就是网址
│  │  │  ├─ ko.md  en.md  zh.md    哪种语言有就写哪个文件，至少一个
│  │  └─ first-cafe-product-shoot/
│  │     └─ ko.md …
│  └─ media/                   ⚙ 自动生成：照片清单（avatar / gallery / posts/<slug>）
├─ media.config.ts             照片来源、包含/排除规则、输出尺寸
├─ media-src/                  小量原图（头像、文章用图），不进 git
├─ public/
│  ├─ media/…                  ⚙ 自动生成：WebP 各尺寸（文件名带内容哈希）
│  ├─ privacy-policy/*.html    🔒 原样保留
│  ├─ support/TrapIt/…         🔒 原样保留
│  └─ resources/favicon/…
├─ src/
│  ├─ main.tsx                 入口：先处理旧 #/ 链接，再挂载路由
│  ├─ app/  router.tsx  providers/（I18n、Theme、Motion）  layout/（导航、页脚、Ctrl+K 搜索面板）
│  ├─ i18n/ ko.ts en.ts zh.ts  detect.ts
│  ├─ content/                 运行时读取：posts.ts、gallery.ts（封装 virtual: 模块）
│  ├─ components/ ui/ bento/ blog/ gallery/
│  ├─ pages/  Home Blog Post Gallery Studio About Widgets WidgetPage Search NotFound
│  ├─ widgets/ registry.ts  shared/  focus-timer/ todo/ notes/ golden-hour/ palette/ exif/ caption/ picker/ qr/ world-clock/
│  └─ styles/ tokens.css  index.css  prose.css
├─ vite-plugins/content.ts     Markdown / 文章索引 / 搜索索引
├─ scripts/ media.ts  postbuild.ts  verify-dist.ts
└─ netlify.toml
```

现在根目录下的 `App.tsx`、`components/`、`views/`、`constants.ts`、`types.ts`、`index.tsx` 会迁移进 `src/` 后删除。`metadata.json` 和 README 里 AI Studio 的说明也一起清掉。

---

## 4. 路由与网址

| 网址 | 页面 | 备注 |
|---|---|---|
| `/` | 首页：霓虹便当格 + 最新文章 + 相册条 + 工作室 + 小工具入口 | |
| `/blog` · `/blog?tag=Unity` | 文章列表，可按标签筛选 | |
| `/blog/:slug` | 文章页 | 构建时为每篇文章生成带分享预览信息的 HTML |
| `/gallery` · `/gallery/:photoId` | 相册：顶部 Instagram 资料卡 + 照片网格 + 大图浏览 | 每张照片都有可分享的链接 |
| `/studio` | Raindow Studio：Trap It、Love Me Love My Hair | 原来的工作室内容放到这里 |
| `/about` | 关于我 | |
| `/widgets` · `/widgets/:id` | 小工具大厅 / 单个工具 | 每个工具都有自己的网址 |
| `/search?q=` | 搜索页（也可以按 `Ctrl/⌘+K` 在任何页面打开搜索面板） | |
| `*` | 霓虹风格 404 | |
| `/privacy-policy/TrapIt.html` 等 3 个页面 | 静态文件，原样保留 | 🔒 |
| `/rss.xml` `/rss.{ko,en,zh}.xml` `/sitemap.xml` `/robots.txt` | 构建时生成 | |

**Netlify 规则**：`/*  /index.html  200`（单页应用兜底）。真实存在的文件（三个法律页面、`dist/blog/<slug>/index.html`、图片）会被优先返回，不受这条规则影响，所以不需要 `force`。

**旧链接兼容**：浏览器不会把 `#` 后面的部分发给服务器，所以这件事只能在前端处理。在 `main.tsx` 挂载路由之前：

```ts
if (location.hash.startsWith('#/')) history.replaceState(null, '', location.hash.slice(1));
// /blog/1 → 文章页按 frontmatter 里的 legacyIds 找到 trap-it，然后 <Navigate replace>
```

---

## 5. 多语言（D7）

### 5.1 界面语言怎么决定

```mermaid
flowchart TD
  A[打开网站] --> B{"网址带 ?lang= ?"}
  B -- 是 --> S["用它，并存入 localStorage"]
  B -- 否 --> C{"localStorage 有之前的选择?"}
  C -- 是 --> U[用之前的选择]
  C -- 否 --> D{"navigator.languages 依次匹配<br/>ko* / zh* / en*"}
  D -- 匹配到 --> M[用第一个匹配到的]
  D -- 都不匹配 --> K[韩文 ko]
```

- 语言**不放进网址路径**（不做 `/en/blog/...`）。分享特定语言的链接可以加 `?lang=en`。
  - 代价：搜索引擎只会收录一个语言版本。对个人博客可以接受，以后需要时可以升级成路径前缀。
- 切换语言时：更新 `<html lang>` 和页面标题，并保留当前页面。
- 界面文字放在 `src/i18n/{ko,en,zh}.ts`。以 `ko.ts` 为基准，另外两个文件用 `satisfies typeof ko` 检查，**少翻译一个词就会编译报错**，取代现在到处写 `// @ts-ignore` 的做法。

### 5.2 名字

| 语言 | 主名 | 副标 |
|---|---|---|
| ko | 대안 | DeiAn · 大安 |
| en | DeiAn | 대안 · 大安 |
| zh | 大安 | DeiAn · 대안 |

导航栏左上角的字标固定显示 **DeiAn**。工作室名字统一写成 **Raindow Studio**，修正现在的拼写错误 "Randow"。

### 5.3 文章的语言（每篇可以只写一种，也可以写三种）

- 一篇文章的文件夹里可以有 `ko.md` / `en.md` / `zh.md` 中任意几个，至少一个。
- 访客当前语言没有这个版本时，按 **当前语言 → ko → en → zh** 的顺序找第一个存在的版本来显示，并在文章顶部提示，例如"이 글은 中文로만 제공됩니다 / This post is only available in 中文"。
- 文章列表显示所有文章，每篇用它最合适的语言版本，并标出可用语言（如 `KO · ZH`）。
- **公共信息只写一次**：日期、标签、封面、分类写在主文件里（有 `ko.md` 就是它，否则按 en → zh 顺序取第一个）。其他语言文件只需要写 `title`、`summary` 和正文，构建插件会自动合并。

---

## 6. 内容管线：Markdown 文章（D4、FR-4）

### 6.1 Frontmatter 格式（构建时用 zod 校验，写错了构建会失败并指出文件和字段）

```yaml
---
title: "Trap It: 구글 플레이 출시"     # 每种语言都要写
summary: "Unity로 만든 캐주얼 아케이드 게임"  # 每种语言都要写，用于列表、分享预览、RSS
date: 2025-12-05                       # ↓ 只需在主文件里写
updated: 2026-12-10                    # 可选
category: dev                          # dev | photo | life，决定霓虹配色
tags: [Game, Unity, Android]
cover: ./trapit-banner.png             # 指向本文图片集里的图片
draft: false                           # true = 本地能看到，线上构建时跳过
legacyIds: ["1"]                       # 旧的 /#/blog/1 链接跳到这里
---
```

### 6.2 正文能写什么

| 写法 | 效果 |
|---|---|
| 标准 Markdown 与 GFM（表格、列表、删除线） | ✓ |
| ` ```ts ` 代码块 | Shiki 在构建时高亮：暗色用 Synthwave '84 主题，亮色用 GitHub Light，切换主题时不会闪烁 |
| `![说明](./cafe-03.jpg)` | 自动换成响应式图片（`srcset`、懒加载、模糊占位图），点击放大 |
| `[![Trap It](./trapit-banner.png)](https://play.google.com/…)` | 可点击的图片链接（替代现在 Trap It 文章里的 `image + url` 写法） |
| `:::gallery` … `:::` | 多张图片排成网格并可以连续浏览，适合咖啡店那种照片文章 |
| `::video[说明]{src=ad poster=shot-1}` | 播放视频：文件放在 `public/video/<slug>/ad.mp4`，`poster` 是该文章图片集合里的一张截图（决定封面和宽高比）。竖版视频不会超过屏幕高度 |
| `:::note` / `:::warn` | 霓虹风格的提示框 |
| 原始 HTML | **不支持**（不开启 `rehype-raw`），从根本上避免 XSS |

找不到的图片引用会让**构建失败**，而不是在线上显示一张裂图。

### 6.3 插件 `vite-plugins/content.ts` 输出什么

```mermaid
flowchart LR
  MD["content/posts/*/*.md"] --> P["content 插件<br/>gray-matter → zod 校验<br/>remark-gfm → remark-directive<br/>→ rehype-slug → Shiki → 图片改写"]
  MJ["content/media/posts/*.json"] --> P
  P --> V1["virtual:posts<br/>全部文章的元数据（小，首页和列表直接用）"]
  P --> V2["每个 .md 变成一个懒加载模块<br/>{ html, toc, readingTime }"]
  P --> V3["search-index.[hash].json<br/>（单独的文件，打开搜索时才下载）"]
  P --> V4["virtual:gallery-latest<br/>首页相册条用的最新 8 张"]
```

- 文章正文通过 `import.meta.glob('/content/posts/*/*.md')` 懒加载，**一篇文章一个文件块**，首页不会下载任何正文。
- 阅读时长：中文、韩文按每分钟 500 字，英文按每分钟 200 词。
- 目录（TOC）：从 h2 和 h3 提取，桌面端显示在侧栏并固定位置。

### 6.4 迁移现有内容

| 现在 | 之后 |
|---|---|
| `constants.ts` 里的 `BLOGS[0]`（Trap It） | `content/posts/trap-it/{ko,en,zh}.md`，`legacyIds: ["1"]`，横幅图进入该文章的图片集 |
| `constants.ts` 里未提交的重复文章 | 丢弃 |
| 40 张 picsum 占位图 | 删除，换成真实相册 |
| `TAGS` / `SKILLS_LIST` / `MOTTOS` | 合并到 `content/site.ts`，供关于页和首页工具条使用 |

---

## 7. 照片管线（D5、D6、FR-3）

### 7.1 照片来源与分组（写在 `media.config.ts`）

```ts
export default {
  widths: [480, 960, 1600],                  // 不会比原图放大
  collections: {
    avatar:  { source: 'media-src/avatar', include: ['*.jpg'] },
    gallery: { source: 'C:/Users/DeiAnzen/Downloads/photo', exclude: ['Cafe*'], albums: 'subfolders' },
    'posts/first-cafe-product-shoot': { source: 'C:/Users/DeiAnzen/Downloads/photo', include: ['Cafe*'] },
  },
} satisfies MediaConfig;
```

- 照片文件夹里的**子文件夹 = 相册**（例如 `photo/2026-首尔夜景/`）；直接放在根目录的照片归入"日常"相册。这样持续上传时，你只需要按习惯建文件夹。
- 现在：25 张进相册，19 张 Cafe 照片进咖啡店文章，3 张头像。

### 7.2 每张照片怎么处理（`npm run photos`）

```mermaid
sequenceDiagram
  participant You as 你/Claude
  participant S as scripts/media.ts
  participant FS as 仓库
  You->>S: npm run photos
  S->>S: 扫描各来源 → 计算内容哈希
  S->>FS: 读取现有清单 content/media/*.json
  alt 哈希已存在
    S-->>S: 跳过（同一张图重复跑不会重复添加）
  else 新照片
    S->>S: exifr 读取拍摄时间/相机/镜头/参数（只读这些，GPS 一律不读）
    S->>S: sharp 自动旋转 → 输出 480/960/1600 宽 WebP（q≈80，去掉所有元数据）
    S->>S: 生成 16px 宽 LQIP（base64）+ 主色调
    S->>FS: public/media/<集合>/<id>-<宽>.webp
  end
  S->>FS: 合并写回清单（保留你手写的说明、置顶、隐藏标记）
  S->>FS: 删除已不在清单里的孤立文件
  S-->>You: 新增 N 张 / 跳过 M 张 / 移除 K 张
```

- **照片 id**：`<日期>-<哈希前 6 位>`，例如 `20261203-a1b2c3`。文件名带哈希，所以可以设置一年的强缓存。
- **日期**：按 EXIF 拍摄时间 → 文件名里的时间（`Image_20261203185027_…`）→ 文件修改时间的顺序取。
  - 你现在的 44 张都**没有 EXIF**（是从社交软件导出的），会用文件名里的时间。
  - 清单里可以手动写 `takenAt` 覆盖。
- **隐私**：发布出去的图片**不带任何元数据**，包括 GPS。清单里也只存相机、镜头、光圈、快门、ISO。
- **原图不进 git**：仓库只存 WebP。最大的 1600 宽版本足够以后重新生成更小的尺寸。估算：每张约 150–250KB（三个尺寸合计），500 张约 100MB。
- **头像原图**：你附上的三张已经复制到 `media-src/avatar/`（`avatar-01-camera`、`avatar-02-shadow`、`avatar-03-negative`）。这个文件夹不进 git，请自己另外保留一份原图。

### 7.3 清单格式

```ts
interface Photo {
  id: string;                    // '20261203-a1b2c3'
  album: string;                 // 'daily' | 子文件夹名
  width: number; height: number; // 原始比例
  takenAt: string;               // ISO 时间
  srcset: { w: number; src: string }[];
  lqip: string;                  // data:image/webp;base64,...
  color: string;                 // 主色调 #rrggbb，用作加载时的底色和霓虹描边
  exif?: { camera?: string; lens?: string; f?: number; shutter?: string; iso?: number; focal?: number };
  // ↓ 可以手写，重跑脚本不会覆盖
  caption?: Partial<Record<Lang, string>>;
  alt?: Partial<Record<Lang, string>>;
  featured?: boolean;            // 首页优先展示
  hidden?: boolean;              // 不展示但保留
}
```

### 7.4 头像（3 张）怎么用

| 位置 | 用法 |
|---|---|
| 首页便当格里的头像格 | 3 张轮播，用故障风（glitch）效果切换，点击也能切换。开启"减少动态效果"时改为淡入淡出 |
| 相册页的 Instagram 资料卡 | `avatar-01-camera` |
| 关于页 | 3 张错落排列 |
| 网站默认分享图 | 构建前用 `avatar-01` 加上名字合成一张 1200×630 的 JPG |
| favicon | 保留现有图标（要换的话另外提） |

---

## 8. 页面与组件

### 8.1 首页（D2：霓虹为主，导航栏下方是便当格）

格子沿用预览 `5-neon-bento.html` 的布局（桌面 4 列 / 平板 2 列 / 手机 1 列），内容换成真实数据：

| 格子 | 数据来源 |
|---|---|
| 自我介绍（2×2） | `site.ts`：主名、副标、一句话介绍、社交按钮 |
| 头像（HUD） | 头像集合，3 张轮播 |
| 首尔时间 | `Intl` + `Asia/Seoul`，每秒刷新 |
| Instagram `@d3ian2en` | 点击打开 IG；有相册角标 → `/gallery` |
| **YouTube · Storyforge `@Storyforge_Rd`**（新增） | 静态卡片 + 链接（可选升级见 10.4） |
| 最新文章 | `virtual:posts[0]` |
| Trap It | `site.ts` 的游戏列表 → Play 商店 |
| 近况 Currently | `site.ts`（三种语言，手动更新） |
| 数字 | 构建时计算：文章数 / 照片数 / 游戏数 / 小工具数 |
| 工具条（滚动） | 技能 + 小工具名称 |
| 打招呼 | `mailto:` 邮箱（见待确认 C1） |

便当格下面依次是：**最新文章 3 篇**、**相册条**（最新 8 张 + 关注 IG 按钮）、**工作室**、**小工具推荐**、页脚。

### 8.2 相册页（D3）

1. **Instagram 资料卡**：头像、`@d3ian2en`、显示名、三种语言的简介、Follow 按钮。数据写在 `site.ts` 里手动维护，不调用 Instagram API。
2. **相册筛选**：全部 / 日常 / 各个子文件夹相册。
3. **网格**：默认是 IG 风格的 3 列正方形网格（你的照片多数是 1:1）；可以切换为按原始比例的瀑布流。
4. **大图浏览**：
   - 键盘 ← → 和手机左右滑动切换，Esc 关闭
   - 网址同步为 `/gallery/:id`，可以分享单张照片
   - 显示拍摄信息（有的话）
   - 预加载下一张
5. 懒加载 + LQIP 模糊占位 + 主色调底色，滚动时不会跳动（CLS ≈ 0）。

### 8.3 文章页

- 封面、标题、日期、阅读时长、标签、语言切换（只显示该文章实际有的语言）
- 目录：桌面端在侧栏，手机端可折叠
- 阅读进度条
- 上一篇 / 下一篇
- 分享按钮：复制链接；手机上用系统分享（Web Share API）
- 阅读量（可选，见 10.3）
- **不做评论**（D9）

### 8.4 全站外壳

- **导航**：首页、博客、相册、工作室、小工具、关于；右侧是搜索（`Ctrl/⌘+K`）、语言、主题。手机端改为底部弹出的菜单。
- **主题**：默认暗色霓虹。可以切换亮色，切换后记住。这个选择会记在 `localStorage`，并在页面加载前通过内联脚本设置，避免闪白。
- **动效**：开启"减少动态效果"时，粒子、故障效果、跑马灯、光标光晕全部停止。光标光晕只在桌面（`pointer: fine`）显示。

---

## 9. 小工具（D8）

### 9.1 公共架构

```ts
interface WidgetDef {
  id: string;                         // 网址：/widgets/<id>
  icon: LucideIcon;
  category: 'focus' | 'photo' | 'social' | 'fun' | 'util';
  load: () => Promise<{ default: React.ComponentType }>;  // 每个工具单独懒加载
  keywords: Record<Lang, string[]>;   // 进入搜索索引
  isNew?: boolean;
}
```

公共部分放在 `widgets/shared/`：

- `usePersistentState(key, initial, { version, migrate })`：
  - 自动存进 `localStorage`，键名格式 `deian:v1:<工具>:<键>`
  - 带版本号和数据迁移
  - 通过 `storage` 事件让多个标签页同步
  - **会自动读取旧的 `rs_notepad`**，你以前记的笔记不会丢
- `useNow()`、`useWakeLock()`（专注时保持屏幕常亮）、`useNotify()`（浏览器通知 + 用 WebAudio 合成提示音，不需要音频文件）
- **数据备份**：小工具大厅可以导出 / 导入全部工具的数据（一个 JSON 文件）。因为数据只在这个浏览器里，换设备时可以用它搬过去。

### 9.2 优化现有的 3 个

| 工具 | 现在的问题 | 改进 |
|---|---|---|
| 专注计时（番茄钟） | 每秒减 1 的写法在后台标签页会严重变慢；刷新页面计时就丢了；没有提醒；文字是写死的英文 | 记录结束时间点并据此计算，所以后台也准确；刷新后能接着计时；自定义时长；每 4 轮一次长休息；结束时浏览器通知 + 提示音；标签页标题显示倒计时；今日完成数；空格键开始/暂停、R 键重置；**白噪音混音器**（雨声、粉噪、棕噪，都由 WebAudio 实时生成） |
| 待办 | **刷新就全部丢失**（没有保存）；没有编辑功能 | 自动保存；双击编辑；拖动排序；全部 / 进行中 / 已完成筛选；清除已完成；"专注这一项"一键交给计时器 |
| 记事本 | 只有一页；每打一个字都写一次存储 | 多篇笔记 + 列表；停止输入后才保存；Markdown 预览（`marked` + DOMPurify，只在这个工具里加载）；字数统计；导出 `.md` |

### 9.3 新增 7 个（都在本地运行，没有服务器，没有费用）

| 工具 | 类别 | 做什么 | 依赖 |
|---|---|---|---|
| ☀️ 黄金时刻 Golden Hour | 摄影 | 今天的日出、日落、黄金时刻、蓝调时刻，用时间轴显示；默认首尔，可以选城市或用定位（定位需要访客授权） | `suncalc`（约 3KB） |
| 🎨 照片取色 Palette | 摄影 | 拖入一张照片 → 提取 5–8 个主色，复制 HEX，导出色卡 PNG 或 CSS 变量。照片不会上传 | Canvas + Web Worker |
| 🔍 EXIF 查看与清除 | 摄影 | 查看照片的相机参数、GPS 位置；一键去掉所有元数据并下载，适合发 IG 之前用 | `exifr`（懒加载） |
| ✍️ IG 文案助手 | 社交 | 字数统计（上限 2,200 字）、话题标签计数（上限可以设置，因为 IG 的规则会变）、保留空行、常用标签组 | 无 |
| 🎲 选择困难转盘 | 好玩 | "今天吃什么"转盘 / 骰子 / 抽签；选项会写进网址，可以把链接发给朋友一起转 | 无 |
| 🔳 霓虹二维码 | 实用 | 生成带霓虹配色的二维码，下载 PNG 或 SVG，比如给咖啡店客户用 | `qrcode-generator`（约 4KB） |
| 🌏 世界时钟 | 实用 | 首尔、北京等城市时间对照，拖动滑块找适合开会的时间 | `Intl`，无依赖 |

> 以后还可以加的：Trap It 网页试玩版、像素画板。这次不做。

---

## 10. 搜索、SEO、RSS、统计（D9）

### 10.1 搜索

- 构建时生成 `search-index.[hash].json`，内容包括：
  - 每篇文章每种语言的标题、摘要、标签、正文纯文本
  - 相册名和照片说明
  - 小工具名称和关键词
  - 各个页面
- 打开搜索面板时才下载。用 MiniSearch 支持前缀匹配和模糊匹配；中文和韩文按**两字一组**分词（"咖啡店" → "咖啡""啡店"），所以不需要空格也能搜到。
- `Ctrl/⌘+K` 面板和 `/search?q=` 页面共用同一套逻辑；结果按 文章 / 照片 / 工具 / 页面 分组。

### 10.2 分享预览（NFR-3）与 RSS

`scripts/postbuild.ts` 在 `vite build` 之后运行：

1. 为每篇文章、每个主要页面复制一份 `dist/index.html`，改写 `<head>`（标题、描述、`og:*`、`twitter:*`、canonical），写到 `dist/blog/<slug>/index.html` 等位置。
   - 这样 KakaoTalk、微信、IG 私信、X 这些**不执行 JS 的预览爬虫**也能看到标题和封面。
   - 预览用文章主语言的信息。
2. 封面图另外生成一张 1200×630 的 JPG 作为 `og:image`。有些平台不认 WebP，所以用 JPG。
3. RSS：`/rss.xml` 包含全部文章（各用主语言），`/rss.{ko,en,zh}.xml` 只包含有该语言版本的文章。
4. 生成 `sitemap.xml` 和 `robots.txt`。

> 只改写 `<head>`，而不是在构建时把整个页面渲染成 HTML：实现简单，也足够满足分享预览。代价是搜索引擎收录依赖它执行 JS（Google 会执行）。需要时可以升级成完整的预渲染。

### 10.3 访问统计与阅读量（可选，需要你注册一次）

推荐 **GoatCounter**：

- 免费（个人非商业用途）
- 不用 cookie，所以不需要同意弹窗
- 脚本约 3KB
- 提供公开的计数接口，可以在文章页显示"阅读 123 次"

需要你在 goatcounter.com 注册一个站点代码（例如 `deian`），大约 2 分钟。拿到代码后我把它写进配置就生效。**不注册的话，这一项整体关闭，不影响其他功能。**

（Netlify 自带的统计是付费的，不用。）

### 10.4 YouTube 卡片自动显示最新视频（可选）

- 构建时读取 Storyforge 频道的 RSS，取最新 3 个视频写进首页卡片。读取失败时退回静态卡片，**不会导致构建失败**。
- 想让它每天自动更新：用 GitHub Actions 定时任务触发 Netlify 的构建钩子（build hook），每天构建一次，每月约 45 分钟，在免费的 300 分钟以内。
- 默认先不开，你想要时再加。

### 10.5 离线 / 安装到桌面（可选，放在最后）

用 `vite-plugin-pwa` 让小工具离线也能用，网站可以"添加到主屏幕"。网页本身每次都取最新版本，避免发布后有人看到旧版。

---

## 11. Netlify 与安全

### 11.1 `netlify.toml`（草案）

```toml
[build]
  command = "npm run build"        # = tsc --noEmit && vite build && tsx scripts/postbuild.ts && tsx scripts/verify-dist.ts
  publish = "dist"

[build.environment]
  NODE_VERSION = "22"

[[redirects]]                       # 单页应用兜底；真实存在的文件优先返回
  from = "/*"
  to = "/index.html"
  status = 200

[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/media/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=(self)"
```

- **CSP（内容安全策略）**写在 `index.html` 的 `<meta>` 里，而不是 HTTP 头里，这样不会影响三个旧的法律页面。只允许本站资源，以及（开启统计时的）`gc.zgo.at` 和 `*.goatcounter.com`。
- **`verify-dist.ts` 是构建守门员**，以下任何一条不满足，构建就失败，Netlify 不会发布坏版本：
  - 三个 Google Play 页面存在
  - 每篇文章都有对应的预览 HTML
  - sitemap 和 RSS 存在
  - `dist` 里没有遗留的 `aistudiocdn` 和 `cdn.tailwindcss`

### 11.2 安全要点

| 风险 | 对策 |
|---|---|
| 照片泄露位置 | 管线不读取也不输出 GPS；发布出去的图片不带任何元数据 |
| XSS | 文章不允许原始 HTML；笔记预览经过 DOMPurify 过滤；转盘选项按纯文本显示 |
| 外部链接 | 统一加 `rel="noopener noreferrer"` |
| 密钥 | 本站没有任何密钥；GoatCounter 代码本来就是公开的；`.netlify` 已经在 `.gitignore` 里 |
| 依赖 | 新增依赖都很小、MIT 或 BSD 许可；`sharp`、`exifr`、`zod` 等只在构建或本地使用 |

### 11.3 发布流程（由 Claude 操作，NFR-7）

```mermaid
sequenceDiagram
  participant C as Claude
  participant N as Netlify CLI
  participant U as 你
  participant G as GitHub main
  C->>C: 在 redesign 分支上完成一个阶段，本地构建
  C->>N: netlify deploy --dir dist（预览，不影响正式站，不占构建分钟）
  N-->>C: 预览网址 https://<id>--raindowstudio.netlify.app
  C->>U: 发预览网址 + 截图（手机 390 / 平板 768 / 桌面 1280）
  U-->>C: 确认（或提修改）
  C->>G: 合并并推送（需要你明确同意才会推送）
  G->>N: 自动构建正式版
  C->>N: 检查部署状态，并验证：三个法律页面 200、文章页分享预览、旧 #/ 链接跳转
  alt 出问题
    C->>N: 恢复到上一个正常的部署（秒级回滚）
  end
```

---

## 12. 实施阶段

| 阶段 | 内容 | 完成标准 | 规模 |
|---|---|---|---|
| **P0 基础整理** | 丢弃重复文章；去掉 CDN 版 Tailwind 和 importmap；改为构建时生成样式；修复 `/index.css` 404；加 `netlify.toml`；改用干净网址并兼容旧 `#/` 链接；加 `verify-dist` | 网站外观不变，`/blog` 能直接打开，三个法律页面正常 | S |
| **P1 外壳与设计令牌** | `src/` 新结构；霓虹令牌（暗 / 亮）；导航、页脚、主题；多语言重构 + 语言检测；`site.ts` | 预览版能切换三种语言和两种主题；手机 390px 宽度下没有横向滚动 | M |
| **P2 文章管线** | content 插件；迁移 Trap It；文章列表和文章页（目录、代码高亮、语言回退提示） | 新建一个 `.md` 文件就能出现新文章；`/blog/1` 跳到 `/blog/trap-it` | M |
| **P3 照片管线与相册** | `media.ts`；头像、相册、咖啡店文章三个图片集；相册页 + 大图浏览 + IG 卡片；**咖啡店文章**（文字由我起草，你审） | `npm run photos` 重复执行结果一样；图片没有 EXIF；Lighthouse 中 CLS ≈ 0 | M |
| **P4 首页便当格** | 按预览 5 实现全部格子 + 首页各段；工作室页；关于页；404 | 和预览 5 一致；手机移动端 Performance ≥ 85 | M |
| **P5 小工具** | 公共架构；优化 3 个旧工具；新增 7 个（顺序：黄金时刻 → 照片取色 → EXIF → IG 文案 → 转盘 → 二维码 → 世界时钟） | 每个工具有独立网址、单独懒加载、刷新后数据还在 | L |
| **P6 搜索、SEO 与扩展功能** | 搜索索引 + `Ctrl/⌘+K` 面板；分享预览 HTML、RSS、sitemap；GoatCounter（如果你注册了）；可选：YouTube 自动更新、离线 / 安装 | 分享链接有预览卡片；RSS 验证通过 | M |
| **P7 上线** | 合并 main；验证正式站；删掉 `design-previews/`；更新 README（怎么写文章、怎么加照片） | 正式站全部检查通过 | S |

**测试**：

- 单元测试（vitest）覆盖：语言检测、文章语言回退、frontmatter 校验、图片引用改写、中韩二元分词、计时器计算、照片管线的去重与排除规则
- 每次构建都会运行 `verify-dist`
- 每个阶段都用无头 Chrome 截三种宽度的图检查一遍

---

## 13. 需求对照表

| 需求 | 对应设计 |
|---|---|
| D1 个人博客为主，工作室为辅 | §8.1 首页结构、`/studio` |
| D2 霓虹 + 便当格 | §8.1、§8.4、P4 |
| D3 Instagram 资料卡放在相册页 | §8.2 |
| D4 Markdown 写作 | §6 |
| D5–D6 名字、社交、头像、照片 | §5.2、§7、`site.ts` |
| D7 语言：系统 → 韩文 | §5.1 |
| D8 小工具：保留 + 优化 + 新增 | §9 |
| D9 不做评论，其余免费功能都做 | §10（RSS、分享预览、搜索、统计） |
| NFR-1 移动端优先 | §8、P1 / P4 完成标准 |
| NFR-2 性能 | §2（去掉 CDN、按路由拆分、构建时渲染 Markdown、WebP + LQIP、字体子集） |
| NFR-3 可分享的文章链接 | §4、§10.2 |
| NFR-4 无障碍 | §8.4 减少动态效果；两种主题的对比度在 P1 验证 |
| NFR-5 零额外费用 | §1、§10.3（GoatCounter 免费）、§10.4（在免费构建分钟内） |
| NFR-6 部署方式不变 | §11.3 |
| NFR-7 站长不需要手动操作 Netlify | §11 |

---

## 14. 待确认（不影响 P0–P2 开工）

| # | 问题 | 默认做法（你不回复就按这个） |
|---|---|---|
| C1 | "打招呼"格子用哪个邮箱？ | `support@raindowstudio.com`（隐私政策里用的就是它） |
| C2 | 咖啡店文章：店名能写出来吗？拍摄时间、器材、想说的话？ | 我先根据照片起草三种语言的草稿，店名先写成"一家咖啡店"，你再改 |
| C3 | 要访问统计和阅读量吗？要的话请注册 GoatCounter，把站点代码告诉我 | 不开 |
| C4 | YouTube 卡片要每天自动更新最新视频吗？ | 先做静态卡片 |
| C5 | 默认主题：暗色霓虹（推荐，品牌感更强），还是跟随系统？ | 暗色 |
| C6 | 希望什么时候上线（原来的 Q8）？ | 按阶段推进，每个阶段发预览给你 |
