# newHomePage

每次按 `Ctrl+T` 新开标签页，不是一片惨白，就是各种塞满广告的导航页。想干点顺手的小事——洗个带追踪尾巴的链接、临时记句话、开个番茄钟放点雨声、查下这个月又交了多少会员费——得切五六个标签页或打开一堆小软件。

所以我干脆把自己平时最常用的一堆小工具，全塞进了浏览器的第一屏，做了这个叫 **newHomePage** 的 Bento 个人工作台。

它用同一套代码打包了两份产物：

- **电脑端（`dist-ext/`）**：Chrome 新标签页扩展（Manifest V3），按一下 `Ctrl+T`（Mac `Cmd+T`）秒开，还能直接搜本地 Chrome 书签。
- **手机 / 平板端（`dist-web/`）**：线上响应式 PWA，iPad 横屏是完整的 Bento 网格，iPhone 竖屏会自动排成单列卡片流并避开刘海/底部安全区，用 Safari「添加到主屏幕」就能像独立 App 一样全屏用。

数据默认**先存本地**，断网也能打开就用；改完东西后台会悄悄防抖同步。自带一套基于 **Cloudflare Pages + KV** 的免费同步接口（`functions/api/sync.ts`），基本零成本实现三端互通；你要是不想用 Cloudflare，也能换成 **Supabase**、**WebDAV**，或者老老实实一键导出 `.json` 本地备份。

---

## 里面装了哪些卡片？（默认 13 张）

### 工作台：干活写代码顺手用得上的

- **今日要事**：按早、中、晚三栏拆一下今天要做的事，附带进度条，不至于一整天盯着一整屏待办发呆。
- **白噪音 × 番茄专注钟**：内置 4 轨离线自然声景（走 Web Audio，不用联网也能放）和实时频谱，倒计时一开自动联动声音，省得再去 B 站找白噪音视频挂着。
- **云端快捷网址分组**：三端同步的常用入口，不用在每个设备上重新理书签。
- **文本·链接洗白机**：专治复制粘贴的脏东西——一键删掉链接后面那一长串追踪参数、修好从 PDF 里拷出来的诡异断行、顺手给中英文之间补空格，或者在发出去之前给隐私内容打码。
- **在等谁**：专门记那些“我这边干完了、还在等别人回复/处理”的事，逾期自动标红置顶，免得忙起来忘了催。
- **Markdown 灵感便签**：脑子里闪过什么先扔进去。
- **开发者百宝箱**：JSON 格式化、时间戳转换、Base64/URL 编解码、离线二维码生成，再也不用为了转个小字符串专门去找广告满天飞的在线工具站了。

### 生活看板：管管平时的小琐事

- **订阅刺客雷达**：把每个月悄悄扣钱的会员全列出来，算清每月/每年一共花了多少、换算成多少杯咖啡、下一笔哪天扣费，还能点一下试算“停掉它能省多少”。
- **每周习惯打卡矩阵**：这周坚持了几天，一眼看明白。
- **实时天气**：接的 Open-Meteo（免 API Key），能看未来 3 天的温差条。
- **月历卡片**：平时顺手看日期。
- **倒数日 & 时间进度条**：挂了今日 / 本周 / 今年的进度条，提醒自己时间跑得有多快。
- **一周餐单 & 今天吃什么**：提前排好菜单，实在纠结就交给随机按钮决定。

---

## 几个用着挺顺手的小设计

- **聚合搜索 & `⌘K / Ctrl+K` 命令面板**：除了直接切 Google、百度、GitHub、B 站、ChatGPT、Gemini（也能输 `/gh 关键词` 快捷直达），还会一起搜你本地的 Chrome 书签和云端快捷网址。
- **沉浸专注模式（Zen Mode）**：想干正事的时候一键收起所有杂项，屏幕上只留一个大时钟、番茄钟、白噪音和当前最重要的一件事。
- **主题工作室（Theme Studio）**：默认是看着比较柔和的**暖奶油**配色，不喜欢也能切极客深色、多种壁纸毛玻璃，或者贴一张自己的高清壁纸 URL。改了全局强调色之后，所有卡片、音频频谱，甚至你自己生成的 AI 卡片都会跟着一块变色。
- **BYOK AI 卡片工坊**：要是现有卡片不够用，填上你自己的 DeepSeek / OpenAI 或兼容接口 Key，说一句话就能在沙箱里生成一个可交互的小卡片，也能导出成 `.nhp-card.json` 分享给别人。没填 Key 也没关系，里面先放了 3 张现成示例（喝水打卡环、4-7-8 呼吸放松器、汇率速算）可以直接玩。
- **原创 Logo 和多尺寸图标**：自己画了一套「暖光积木窗格（Bento Spark）」矢量 Logo，内置 `16 / 32 / 48 / 128 / 180 / 192 / 512px` 多端高清图标，放哪都不会糊。

---

## 快速开始

### 1. 本地开发与构建

```bash
npm install

# 本地开发预览
npm run dev

# 同时构建双端产物（dist-web 给 iOS PWA，dist-ext 给 Chrome 扩展）
npm run build

# 如修改了图标脚本，可重新生成全套 PNG 图标
npm run icons
```

### 2. 安装到 Google Chrome 充当新首页

1. 运行 `npm run build:ext`（或 `npm run build`），生成 `dist-ext/` 目录。
2. 在 Google Chrome 地址栏输入并打开：`chrome://extensions/`
3. 开启右上角的 **「开发者模式」**。
4. 点击左上角 **「加载已解压的扩展程序」**，选择本项目下的 `dist-ext` 文件夹。
5. 按 `Ctrl+T`（Mac `Cmd+T`）新建标签页，若弹出提示选择 **「保留更改」**，就能直接用上 **newHomePage** 了。

### 3. 免费部署到 Cloudflare Pages + KV（解锁 iPhone / iPad + 三端云同步）

1. 将本项目推送到你的 GitHub 仓库（私有/公开均可）。
2. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)：
   - 进入 **Storage & Databases -> KV**，点击 **Create a namespace**，命名为 `newhomepage-sync`。
   - 进入 **Workers & Pages -> Create -> Pages -> Connect to Git**，选择本仓库：
     - **Build command**: `npm run build:web`
     - **Build output directory**: `dist-web`
   - 部署完成后，进入该 Pages 项目的 **Settings -> Functions -> KV namespace bindings**：
     - **Variable name**: `NHP_SYNC_KV`（必须完全一致）
     - **KV namespace**: 选择刚刚创建的 `newhomepage-sync`
   - （可选）在 **Environment variables** 添加一个自定义 `NHP_ADMIN_SALT` 随机盐值。
   - 在 **Deployments** 中点击 **Retry deployment** 让绑定生效。
3. 你现在就有了专属 HTTPS 网址（如 `https://your-newhomepage.pages.dev`）和免费的边缘同步接口 `/api/sync`。

### 4. 配置三端互通（Chrome + iPhone + iPad）

- **在 iPhone / iPad 上**：
  1. 用 **Safari** 打开你的 Cloudflare Pages 网址（如 `https://your-newhomepage.pages.dev`）。
  2. 点击底部 **分享图标 -> 添加到主屏幕**，桌面会出现暖橙色 Bento 图标，点开即可全屏独立运行。
  3. 点开右下角 **云朵图标（云同步）** → 选择 **Cloudflare Pages + KV** → 域名可留空 → 填入你的**私人同步口令**（建议 10 位以上）→ 点击「测试连接」与「立即同步」。
- **在电脑 Chrome 扩展上**：
  1. 点开顶部或底部 **云同步** → 选择 **Cloudflare Pages + KV**。
  2. 域名填入你的 Cloudflare Pages 网址（`https://your-newhomepage.pages.dev`）。
  3. 填入与 iPhone / iPad **完全相同的同步口令** → 点击「立即同步」。

之后三端改待办、加网址、勾选打卡、切换主题都会自动同步，也随时可以一键导出 `.json` 存本地备份。

---

## 目录结构

```text
├── extension/manifest.json    # Chrome Manifest V3 扩展清单
├── functions/api/sync.ts      # Cloudflare Pages + KV 免费云同步后端
├── public/
│   ├── icons/                 # 矢量 Logo 与多尺寸 PNG 图标
│   ├── manifest.webmanifest   # iOS / Web PWA 清单
│   ├── sandbox.html           # MV3 & Web 兼容的 AI 自定义卡片沙箱
│   └── sw.js                  # 离线优先 Service Worker
├── scripts/
│   ├── build-target.mjs       # 双端构建脚本（web / ext）
│   └── generate_icons.py      # 抗锯齿矢量 PNG 图标生成器
├── supabase/schema.sql        # 可选 Supabase 同步建表脚本
└── src/                       # React + TypeScript + Tailwind CSS v4 前端源码
```
