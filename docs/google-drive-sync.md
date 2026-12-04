# 小工具数据的 Google Drive 自动同步：设置说明

`/widgets` 里的小工具（笔记、待办、专注计时器、配色、抽签……）可以把数据**自动**保存到访客自己的 Google Drive，换设备时自动拉回来。完全在浏览器里运行：不需要服务器，不产生费用。

- 只申请 `https://www.googleapis.com/auth/drive.appdata` 权限。数据放在 Drive 的**私有应用文件夹**（appDataFolder）里，用户在 Drive 界面看不到这个文件，本站也**看不到用户的其他任何文件**。
- 没有配置 Client ID 时，这个功能**完全隐藏**：不显示按钮，不加载 Google 脚本，CSP 里也不加 Google 的地址。

---

## 一、你需要做的事（约 10 分钟）

### 1. 创建 Google Cloud 项目
1. 打开 <https://console.cloud.google.com/>，用你的 Google 账号登录。
2. 顶部项目选择器 →「新建项目」，名字随意（例如 `raindowstudio-site`）→ 创建，并切换到这个项目。

### 2. 启用 Google Drive API
「API 和服务」→「库」→ 搜索 **Google Drive API** →「启用」。

### 3. 配置 OAuth 同意屏幕（新版控制台叫「Google Auth Platform」）
1. 「API 和服务」→「OAuth 同意屏幕」（或左侧「Google Auth Platform」→「开始」）。
2. **应用信息**：应用名称（例如 `DeiAn Tools`）、用户支持邮箱填你的邮箱。
3. **受众 / 用户类型**：选择 **External（外部）**。
4. **联系信息**：填你的邮箱 → 同意政策 → 创建。
5. **数据访问 / 范围**：「添加或移除范围」→ 勾选（或手动粘贴）
   `https://www.googleapis.com/auth/drive.appdata` → 保存。
   这是 Google 认定的**非敏感范围**，不需要安全审核。
6. **发布状态**二选一：
   - **Testing（测试）**：只有你添加的「测试用户」能连接。在「受众 → 测试用户」里**把你自己的 Gmail 加进去**。只给自己用的话这样就够了。
   - **发布为正式版（In production）**：任何访客都能用。因为只用非敏感范围，通常无需审核即可发布（若上传了应用图标，Google 可能要求简单的品牌验证）。正式版需要在应用信息里填首页链接和隐私政策链接。

### 4. 创建 OAuth 客户端 ID
1. 「API 和服务」→「凭据」→「创建凭据」→「OAuth 客户端 ID」（新版：「Google Auth Platform → 客户端 → 创建客户端」）。
2. 应用类型选 **Web 应用**，名称随意。
3. **已获授权的 JavaScript 来源**（Authorized JavaScript origins）添加：
   - `https://raindowstudio.com`
   - `https://www.raindowstudio.com`（如果 www 也能访问）
   - `http://localhost:3000`（本地开发）
   - 可选：Netlify 的固定地址，例如 `https://<你的站点名>.netlify.app`，或分支预览 `https://redesign--<你的站点名>.netlify.app`
   > 注意：Google **不支持通配符**，`https://deploy-preview-*--xxx.netlify.app` 这种每个 PR 不同的预览地址无法一次性加入。在未加入的地址上点击「连接」会看到 Google 的 `origin_mismatch` 错误，其他功能不受影响。
4. **已获授权的重定向 URI**：留空（本站用的是弹窗式 token 模式，不需要）。
5. 创建后复制 **客户端 ID**（形如 `1234567890-xxxx.apps.googleusercontent.com`）。这个 ID 是公开信息，可以放在前端；**不需要、也不要使用客户端密钥（Client secret）**。

### 5. 把 Client ID 交给网站
- **Netlify（正式站）**：Netlify 后台 → Site configuration → Environment variables → Add variable：
  - Key：`VITE_GOOGLE_CLIENT_ID`
  - Value：上一步复制的客户端 ID
  - 保存后重新部署（Deploys → Trigger deploy）。构建时会自动把它写进页面，并在 CSP 里加上 Google 的地址。
- **本地开发**：在项目根目录新建 `.env.local`（`*.local` 已在 `.gitignore` 里，不会被提交）：
  ```
  VITE_GOOGLE_CLIENT_ID=1234567890-xxxx.apps.googleusercontent.com
  ```
  然后重启 `npm run dev`。

完成后打开 `/widgets`，底部会出现「Google Drive 同步」卡片；每个工具页右上角也有一个小的同步按钮。

---

## 二、用起来是什么样

| 状态 | 说明 |
|---|---|
| 未开启 | 显示「连接 Google Drive」按钮 |
| 连接中 | Google 弹窗里选择账号并同意 |
| 同步中 / 已同步 · 时间 | 正常工作中 |
| 需要重新连接 | Google 的访问令牌约 1 小时过期。点一次「重新连接」即可（已同意过的账号不会再出现同意页）。期间的修改会保留，重连后自动合并上传 |
| 出错 · 重试 | 网络问题会自动重试几次；也可以手动点「重试」 |

- **断开连接**：撤销授权、停止同步。本机数据保留，Drive 里的文件也保留（下次连接会合并）。
- **删除 Drive 副本**：删除 Drive 里的同步文件并断开连接。本机数据保留。
- 用户也可以随时在 <https://myaccount.google.com/permissions> 移除本站的访问权限。

## 三、同步规则（技术说明）

- Drive 里只有一个文件 `deian-tools.json`（位于 appDataFolder），包含所有 `deian:v1:*` 键的原始值和每个键的修改时间，以及 `updatedAt`。
- **按键合并，后写入者胜出**：每个键在本机有一个时间戳（存在 `localStorage` 的 `deian:sync:meta`，附带值的哈希，所以即使同步关闭期间的修改也能被识别）。两边都有的键取时间更新的一方；只有一边有的键会被保留——两边都不会把对方清空。
- 从未同步过的本机数据（时间未知）与 Drive 冲突时以 Drive 为准；被覆盖的本机未同步值会备份在 `localStorage` 的 `deian:sync:overwritten`，以防万一。
- 本机修改后约 2.5 秒自动上传；切回窗口/标签页时自动拉取（最多每 20 秒一次）；多个标签页之间用 Web Locks 排队，不会同时写入。
- 工具里删除条目属于「修改」，会正常同步；但如果整个键被清掉（例如清除了浏览器数据），下次连接时会从 Drive 恢复。
- 访问令牌保存在 `localStorage`（`deian:sync:token`，最长 1 小时有效，仅限 appDataFolder），这样刷新页面或打开新标签页时不必重新点击。断开连接时会清除并撤销。
- Google 的 token 模式总是通过弹窗获取令牌，而浏览器只允许在用户点击时打开弹窗，所以令牌过期后**不会自动弹窗**，只会显示「重新连接」。

## 四、相关文件

- `src/sync/`：`config.ts`（配置）、`client.ts`（页面使用的轻量入口）、`engine.ts`（同步引擎，按需加载）、`merge.ts`（合并逻辑）、`drive.ts`（Drive REST）、`gis.ts`（Google Identity Services）、`scheduler.ts`
- `src/components/DriveSync.tsx`、`src/styles/drive-sync.css`：界面
- `scripts/csp.ts`：生产环境 CSP（`verify-dist` 会检查）
