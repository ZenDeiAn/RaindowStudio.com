# RaindowStudio.com 改版需求（草稿）

> 状态：需求已确认（Q2–Q7 已回答）· 2026-12-03
> 下一步：架构设计见 [architecture.md](architecture.md) → 确认后 `/sc:implement`

---

## 0. 现状（已核实）

| 项目 | 状态 |
|---|---|
| 域名 | 已赎回。DNS 由 Netlify DNS（NS1）托管，`https://raindowstudio.com` 返回 200，`www` 正确 301 到主域 |
| 邮箱 | MX → `smtp.google.com`（Google Workspace），记录完好 |
| 部署 | Netlify，线上版本是 Vite 构建产物（`/assets/index-*.js`），最后一次提交 2025-12-09 |
| 技术栈 | Vite 6 + React 19 + TypeScript + framer-motion + react-router（HashRouter）；Tailwind 通过 CDN 加载；项目最初由 Google AI Studio 生成 |
| 内容 | 全部写死在 `constants.ts`（3 语言：ko 默认 / en / zh） |
| 照片 | About 头像是猫插画 `Profile.jpg`；Gallery 是 40 张 picsum 随机图（占位） |
| 社交链接 | 页脚 4 个图标都指向占位地址（`https://instagram.com` 等），版权写着 `© 2023 RandowStudio`（拼写错误） |
| 未提交改动 | `constants.ts` 多了一篇与现有文章**完全重复**、且 `id` 也相同（`'1'`）的 Trap It 文章 → 改版前应丢弃或修正 |
| 网址结构 | 用 HashRouter（`/#/blog`），所以 `https://raindowstudio.com/blog` 直接打开是 404；`/index.css` 也是 404（被引用但文件不存在） |
| Netlify 工具 | 已安装 Netlify CLI 26.2.0 并授权（团队 RaindowStudio），本地文件夹已链接到站点 `raindowstudio`；`.netlify` 已加入 `.gitignore` |
| Netlify 站点设置 | 已连接 GitHub `ZenDeiAn/RaindowStudio.com` 的 `main` 分支、自动构建开启、构建命令 `npm run build`、发布目录 `dist`、SSL 开启并强制 HTTPS；线上版本 = 最新提交 `ee1d7c3` |
| 必须保留的页面 | `/privacy-policy/TrapIt.html`、`/privacy-policy/LoveMeLoveMyHair.html`、`/support/TrapIt/delete-account.html`（Google Play 上架要求，地址不能变） |

## 1. 目标

把网站从「Raindow Studio 游戏工作室主页」改成 **以个人博客为主、工作室为辅** 的个人网站，视觉上更 **流行、华丽**。

## 2. 已确认的决定

| # | 决定 | 来源 |
|---|---|---|
| D1 | 定位：个人博客为主，Raindow Studio 作为「Projects/作品」板块保留 | 用户选择 |
| D2 | 视觉风格：**以 4「暗黑霓虹 Neon」为主风格**，在顶部导航栏下方加入 2「Bento」式的组件格子区（自我介绍、头像、首尔时间、Instagram、最新文章、游戏、近况、数字统计、技能、联系方式），格子用霓虹风格重新设计。合并预览：`design-previews/5-neon-bento.html` | 用户选择（预览 4+2） |
| D3 | Instagram：链接 + 个人资料卡片（头像、账号、简介、Follow 按钮），**放在相册（Gallery）页**；不嵌入动态帖子，不需要 API 授权 | 用户选择 |
| D4 | 写作方式：每篇文章一个 Markdown 文件，git push 后 Netlify 自动发布 | 用户选择 |
| D5 | 显示名字：**DeiAn / 大安 / 대안**（英 / 中 / 韩） | 用户回答 Q2 |
| D6 | 社交：Instagram **@d3ian2en**；YouTube **Storyforge @Storyforge_Rd**。头像用用户提供的 3 张图。相册 = `Downloads\photo` 中**除 Cafe 以外**的全部照片，会像相簿一样持续上传；**Cafe 照片单独写一篇博客**（第一次为咖啡店拍产品图） | 用户回答 Q3、Q4 |
| D7 | 语言：保留 韩 / 英 / 中；默认**跟随系统语言**，系统语言不是这三种时用**韩文** | 用户回答 Q5 |
| D8 | 保留 Widgets 和 Search；**优化现有小工具**，并**新增有用、好玩的小工具** | 用户回答 Q6 |
| D9 | **不要评论**；其他功能只要不需要服务器、不产生额外费用就可以做（RSS、统计、阅读量等） | 用户回答 Q7 |

## 3. 功能需求

### FR-1 个人化首页
- 首页主角是本人：个人照片、名字、一句话介绍、社交链接
- 展示最新博客文章（≥3 篇）
- Raindow Studio 游戏以次要板块出现

### FR-2 Instagram 整合（Gallery 页）
- Gallery 顶部显示 Instagram 个人资料卡片：头像、@账号、显示名、简介、「Follow」按钮 → 跳转到 IG 主页
- 导航栏或页脚的 Instagram 图标指向真实账号
- 卡片内容手动维护（改版时填一次，不自动同步）

### FR-3 个人照片
- 替换 About/首页头像为本人照片
- Gallery 的 40 张 picsum 占位图替换为本人照片（来源见 D6，会持续增加）

### FR-4 Markdown 博客
- 每篇文章一个 `.md` 文件，包含 frontmatter（标题、日期、标签、封面图、摘要）
- 支持正文图片、代码块、可点击图片链接（现有 Trap It 文章用到了）
- 现有 Trap It 文章迁移为 Markdown
- 新文章只需新增文件 + push，不需要改代码

### FR-5 保留功能
- 暗色/亮色模式
- 多语言：韩 / 英 / 中，默认跟随系统，否则用韩文（D7）
- Google Play 要求的隐私政策/删除账号页面，地址不变

### FR-6 社交链接与页脚
- 所有社交图标指向真实账号：Instagram、YouTube、邮箱（D6）
- 修正版权信息

### FR-7 小工具
- 保留番茄钟、待办、记事本，并修复现有问题（待办刷新后丢失、计时器在后台不准等）
- 新增有用、好玩的小工具，全部在浏览器本地运行，不需要服务器

### FR-8 搜索、订阅与统计
- 保留并增强搜索（文章、照片、小工具都能搜）
- RSS 订阅、sitemap、分享预览卡片
- 可选：免费、不用 cookie 的访问统计与文章阅读量

## 4. 非功能需求

| # | 需求 | 验收标准 |
|---|---|---|
| NFR-1 | 移动端优先 | 390px 宽度下布局完整、无横向滚动，导航可用 |
| NFR-2 | 性能 | 首页 Lighthouse 移动端 Performance ≥ 85；照片压缩为 WebP/AVIF 并懒加载 |
| NFR-3 | 可分享的文章链接 | 每篇文章有干净、稳定的网址（例如 `/blog/trap-it`），分享到社交平台时显示标题和封面图 |
| NFR-4 | 无障碍 | 动画尊重「减少动态效果」系统设置；文字对比度在两种主题下都达到 WCAG AA |
| NFR-5 | 零额外费用 | 继续使用 Netlify 免费版，不引入付费服务 |
| NFR-6 | 部署方式不变 | push 到 GitHub `main` → Netlify 自动构建发布 |
| NFR-7 | 站长不需要手动操作 Netlify | 构建、重定向、HTTP 头写进仓库的 `netlify.toml`；部署状态、日志、域名和 SSL 检查、回滚由 Claude 通过 Netlify CLI 完成（站长只需一次性授权） |

## 5. 用户故事

- 作为**访客**，我打开首页 3 秒内就知道这是谁的网站、他做什么，并能一键去他的 Instagram。
- 作为**访客**，我在 Gallery 能看到站长拍的照片，并通过资料卡片关注他的 Instagram。
- 作为**站长**，我写一篇新文章只需要新建一个 `.md` 文件并 push，几分钟后网站上就出现。
- 作为**站长**，我把文章链接发给朋友，对方看到的是带标题和封面图的预览卡片。
- 作为 **Google Play 审核**，隐私政策和删除账号页面一直能通过原来的网址打开。

## 6. 待确认问题

| # | 问题 | 为什么需要知道 |
|---|---|---|
| ~~Q1~~ | ~~选哪个风格？~~ → 已定：Neon 为主 + Bento 顶部格子（见 D2） | — |
| ~~Q2–Q7~~ | 已回答 → 见 D5–D9 | — |
| Q8 | 有没有希望上线的时间？ | 排期（剩余的小问题见 [architecture.md §14](architecture.md)） |

## 7. 域名恢复后的收尾事项

- [ ] Namecheap：确认域名状态为 Active，**开启 Auto-Renew**，检查付款方式
- [ ] Namecheap：确认新的到期日，记到日历
- [ ] 邮箱：用外部邮箱给 `@raindowstudio.com` 发一封测试邮件，确认收得到
- [x] Netlify：SSL 证书正常，强制 HTTPS 已开启（2026-12-03 通过 CLI 确认）
- [x] Netlify：站点仍关联 GitHub 仓库 `main` 分支，自动部署开启（2026-12-03 通过 CLI 确认）
- [ ] 本地：处理 `constants.ts` 里重复的那篇 Trap It 文章（改版会替换这个文件，建议直接丢弃该改动）
