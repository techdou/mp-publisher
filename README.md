# MP Publisher · 公众号一键发布器

> 把 Markdown / 富文本 HTML / AI 协作内容渲染成微信公众号一键发布的格式，支持从任意公众号文章反向仿刻模版。

一款 Chrome 扩展（Manifest V3），原生 JS，无框架依赖。与同目录的 [html-visual-editor](../html-visual-editor) 风格一致，可独立加载、互不干扰。

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-blue?logo=googlechrome)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-green)

## ✨ 三大模块

| 模块 | 功能 | 入口 |
|------|------|------|
| **A 渲染** | Markdown / 富文本 HTML → 公众号内联化格式，一键复制到后台 | 侧边栏「渲染」标签 |
| **B 仿刻** | 粘贴公众号文章链接，反向抓取排版样式存为模版（精确/语义化双模式） | 侧边栏「仿刻」标签 |
| **C 抓取** | 在任意网页（AI 对话页、博客）右键「发送到渲染器」，抓选区/正文 | 右键菜单 |

## 🚀 安装

### 1. 克隆并下载第三方库

`vendor/` 目录未入库（第三方库），克隆后需手动下载 marked + highlight.js：

```bash
git clone https://github.com/techdou/mp-publisher.git
cd mp-publisher
mkdir vendor
# Windows PowerShell 用 Invoke-WebRequest，Linux/Mac 用 curl
curl -L -o vendor/marked.min.js https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js
curl -L -o vendor/highlight.min.js https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.9.0/highlight.min.js
```

### 2. 加载扩展

1. 打开 Chrome，访问 `chrome://extensions/`
2. 右上角开启 **「开发者模式」**
3. 点击 **「加载已解压的扩展程序」**，选择本目录 `mp-publisher/`
4. 完成。点击工具栏图标 → 「打开渲染面板」，或用 Chrome 侧边栏打开

## 📖 使用流程

### 场景一：Markdown → 公众号

1. 在侧边栏「渲染」标签，输入类型选 **Markdown**
2. 粘贴你的 Markdown 内容
3. 「套用模版」选一个内置模版（科技蓝 / 极简黑 / 暖橙）
4. 点 **「渲染预览」** → 看 677px 仿真效果
5. 点 **「一键复制」** → 去公众号后台 `Ctrl+V` 粘贴即可

### 场景二：AI 协作内容 → 公众号

1. 在 Cursor / Claude / 任意 AI 网页，让 AI 整理出图文 HTML
2. 选中那段富文本 → 右键 **「发送到公众号渲染器（选区）」**
3. 扩展自动填入渲染面板，选模版 → 渲染 → 复制

### 场景三：仿刻别人好看的排版

1. 在「仿刻」标签，粘贴一篇你喜欢的公众号文章链接（`mp.weixin.qq.com/...`）
2. 选抓取模式：
   - **语义化**（推荐）：只提取标题/正文/引用等规则，通用性强，套到任何内容都协调
   - **精确快照**：1:1 保留原文排版，还原度高
3. 命名 → 点 **「打开并抓取模版」**
4. 模版自动进入「模版库」，下次渲染时可选用

## 🏗️ 项目结构

```
mp-publisher/
├── manifest.json              # MV3 配置
├── background/
│   └── service-worker.js      # 右键菜单 + content→sidepanel 消息中继
├── content/
│   ├── grabber.js             # 模块C：右键抓选区/正文
│   └── extractor.js           # 模块B：抓公众号 #js_content（按需注入）
├── sidepanel/
│   ├── panel.html             # 三标签页主界面
│   ├── panel.css              # 琥珀色调色板（沿用 HVE）
│   └── panel.js               # 主逻辑，串联三模块
├── renderer/
│   ├── engine.js              # 解析 + 自研内联化器 + 片段输出
│   └── preview.js             # 677px 仿真预览容器
├── templates/
│   ├── builtin.js             # 内置 3 模版（科技蓝/极简黑/暖橙）
│   ├── manager.js             # 模版 CRUD
│   └── (analyzer 逻辑内嵌于 extractor.js)
├── storage/
│   └── db.js                  # IndexedDB（模版库 + 草稿）
├── vendor/                    # 第三方库本地化（无 CDN）
│   ├── marked.min.js          # Markdown 解析
│   └── highlight.min.js       # 代码高亮
├── popup/                     # 工具栏弹窗
├── styles/
│   ├── inject.css             # 注入页面的抓取高亮 UI
│   └── highlight-theme.css    # 代码高亮主题（备用）
└── icons/                     # 16/48/128
```

## 🔑 核心技术决策

| 问题 | 方案 |
|------|------|
| 公众号只认 inline style | 自研轻量内联化器（~120 行，无 cheerio/juice 依赖），直接在 DOM 上把模版 CSS 规则合并到 `style` 属性 |
| 复制保留格式 | `navigator.clipboard.write` 写 `text/html` Blob；老浏览器回退到 `execCommand('copy')` |
| 模版存储 | IndexedDB（`templates` + `drafts` 两个仓库），本地优先，无需后端 |
| 公众号文章样式抓取 | clone `#js_content`（发布时已内联化，clone 即保留）；语义模式读 `getComputedStyle` |
| 富文本抓取 | `window.getSelection().cloneContents()`，保留 inline style |

## 🎨 设计约定（与 html-visual-editor 一致）

- **模块模式**：`window.MPP_X = (function(){ ... return {...}; })()` IIFE
- **消息**：`MPP_` 前缀 + `type` 字段区分；content→sidepanel 经 background 中继
- **注入 DOM 标记**：`data-mpp-editor="true"`（便于剥离）
- **CSS 隔离**：`data-mpp-*` 属性选择器 + `!important` + `2147483640+` z-index
- **调色板**：琥珀 `#D97706` 主色

## 📋 消息类型清单

| type | 方向 | 用途 |
|------|------|------|
| `MPP_GRAB_REQUEST` | background → content | 触发选区/正文抓取 |
| `MPP_CONTENT_GRABBED` | content → bg → sidepanel | 抓取结果回传 |
| `MPP_EXTRACT_RUN` | sidepanel → content | 触发模版抓取 |
| `MPP_TEMPLATE_EXTRACTED` | content → bg → sidepanel | 模版抓取结果 |
| `MPP_EXTRACT_FAILED` | content → bg → sidepanel | 抓取失败 |
| `MPP_STATE_CHANGED` | content → bg | badge 状态 |
| `MPP_OPEN_SIDEPANEL` | → bg | 打开侧边栏 |

## 🗺️ 路线图

### 已完成（v0.1）
- [x] 模块 A：Markdown/HTML 渲染 + 内联化 + 仿真预览 + 一键复制
- [x] 模块 B：公众号链接抓取（语义化 + 精确双模式）+ 模版库
- [x] 模块 C：右键「发送到渲染器」（选区 + 正文）
- [x] 3 个内置模版
- [x] 草稿自动保存

### 规划中
- [ ] 图床集成（base64 图片自动上传替换为外链）
- [ ] 可视化微调（复用 html-visual-editor 的拖拽/样式工具栏能力）
- [ ] 模版导出/导入（JSON）
- [ ] 多平台分发（知乎、掘金）

## ⚠️ 已知限制

1. **base64 图片**：公众号不渲染内联 base64，当前会警告提示，需手动在后台替换。后续会做图床自动上传。
2. **仿刻仅支持公众号**：`mp.weixin.qq.com/*`，其他平台（知乎专栏等）可在后续支持。
3. **复制粘贴**：极少数情况下公众号后台粘贴会丢失部分样式，可尝试用 `Ctrl+Shift+V` 或刷新后台。

## 📄 License

MIT
