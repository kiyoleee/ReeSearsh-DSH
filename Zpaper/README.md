# DSH Zotero 论文阅读插件

在 DSH 里直接连接本地 Zotero 文库：读 PDF、划线、翻译、做笔记，并用当前 DSH 模型完成论文分析、算法分析与流程图、背景检索、引用归纳，所有产出可归档。

- 包名：`@local/dsh-zotero-reader`
- 版本：`1.0.0`
- 许可：MIT
- 形态：DSH **Bundle + Host 插件 + Web Client 插件**（三合一）
- 依赖：DSH（含 Web UI）、Zotero 7、一个可用的 DSH 模型

> 本文件是写给「要把它接进 DSH 的人或 Agent」看的。按 §0 的五步做完即可使用，每一步都有可验证的判据。

---

## 0. 给 AI Agent 的接入摘要

如果你是被要求「安装并启用这个插件」的 Agent，按下面顺序执行，**不要跳过验证**。

```
前提检查
  1. DSH 正在运行，且是 Web GUI（你会得到一个 http://127.0.0.1:<port> 地址）
  2. Zotero 7 已启动，本地 API 可用：
     http://127.0.0.1:23119/api/users/0/items/top?limit=1 返回 200
  3. 目标 profile 中已配置可用模型
     （否则阅读/笔记仍可用，只有 AI 功能不可用）

安装
  4. 把本目录放到一个持久位置（不要放在临时目录）
  5. 在 DSH 中执行：
       dsh plugin --profile <profile> add <本目录的绝对路径>
     该命令会：把包加入 profile 依赖 → 安装 → 把包名写入 dsh.profile.bundles
     包的 cordis.patch.yml 会自动插入插件行，无需手改 profile 补丁
  6. 重启 DSH（Host 端代码只在进程启动时加载）

验证（三条都要过）
  7. GET http://127.0.0.1:<port>/zotero-reader/health
     期望 200，且 JSON 中 "ok": true、"zotero": { "ok": true }
  8. GET http://127.0.0.1:<port>/plugins/events（SSE，读第一帧）
     期望 graph.entries 中包含 "@local/dsh-zotero-reader"
  9. 打开 Web UI：左侧栏「自动化任务」图标正下方出现「论文阅读」图标；
     右侧栏「＋」中另有「Zotero 论文阅读」
```

若 `dsh plugin add` 不可用（例如被策略禁用），改用 §3.3 的手动方式。

**不要**把本包解压到 `$DSH_HOME` 内部当作包目录，也**不要**手写 profile 补丁来替代 bundle 机制——除非你确实在做 §3.3 的降级安装。

---

## 1. 功能

| 能力 | 说明 |
|---|---|
| 文库浏览 | 读取 Zotero 分类树、搜索标题/作者/标签/摘要、按类型或「有 PDF」筛选 |
| PDF 阅读 | 基于 PDF.js：连续滚动、缩放、页码跳转、记住上次阅读位置 |
| 划线 / 笔记 | 五色高亮、选区笔记、整页笔记、编辑/删除、跳回原文；Zotero 已有标注只读叠加 |
| 划词翻译 | 选中文字 →「翻译」，就地弹出译文，可复制、可重试 |
| 划词解释 | 选中文字 →「AI 解释」，结合论文上下文解释术语与论证作用 |
| 术语表 | 从选中文字手动加入，可编辑释义、跳回原文、删除；不自动扫描全文 |
| 论文分析 | 总览 / 创新点 / 实验设计 / 结果分析，流式输出并保存 |
| 算法分析 | 定位核心算法、步骤、复杂度；按模型输出的结构化节点/边绘制 SVG 流程图 |
| 背景检索 | OpenAlex 的作者与机构、领域、相关论文；GitHub 代码仓库 |
| 引用归纳 | OpenAlex / Crossref 参考文献 + PDF 参考文献表解析，可让模型归纳结论 |
| 归档 | 重新生成分析时自动保留被替换的旧版本；笔记、术语表、分析可手动整体存档并恢复 |
| 导出 | 一键导出 Markdown（文献信息 + 笔记 + Zotero 标注 + 术语表 + 已保存分析） |

界面语言：中文 / English（跟随 DSH 语言设置）。

---

## 2. 前置条件

### 2.1 DSH

- 需要 **Web 形态**的 DSH：插件通过 `ctx.connection.fetch` 注册 HTTP 路由，并用 `ctx.webServer` 注册健康检查。
- profile 中必须存在 `connection` 服务（`dsh-web-app` 已提供）。

### 2.2 Zotero 7

1. 启动 Zotero。
2. 打开 **设置 → 高级**，勾选「允许其他应用程序与 Zotero 通信」（Allow other applications on this computer to communicate with Zotero）。
3. 确认本地 API 可用：

```bash
curl -s -o /dev/null -w "%{http_code}\n" \
  "http://127.0.0.1:23119/api/users/0/items/top?limit=1"
```

期望输出 `200`。

> Zotero 本地 API 是**只读**的。插件不会修改你的文库，划线/笔记保存在 DSH 侧。

### 2.3 模型

AI 功能走 DSH 自己的 LLM 服务（`ctx.llm`），读取 profile 配置的模型。插件**不要求也不接受**单独的 API Key。

在 DSH 中配置好一个可用模型后，插件内的模型下拉框会自动列出。

---

## 3. 安装

### 3.1 推荐：作为 Bundle 安装

```bash
# 路径按实际位置替换；Windows 建议用正斜杠
dsh plugin --profile desktop add "/absolute/path/to/dsh-zotero-reader"
```

这条命令等价于：

1. 向 `$DSH_HOME/profiles/<profile>/package.json` 的 `dependencies` 写入该路径；
2. 安装到 `node_modules/@local/dsh-zotero-reader`；
3. 把 `@local/dsh-zotero-reader` 加入 `dsh.profile.bundles`。

**然后重启 DSH。** 插件的 `cordis.patch.yml` 会被自动应用，插入：

```yaml
- id: zotero-reader
  name: '@local/dsh-zotero-reader'
  config:
    apiBase: http://127.0.0.1:23119
    maxPaperChars: 60000
    requestTimeoutMs: 15000
```

### 3.2 确认安装结果

`$DSH_HOME/profiles/<profile>/package.json` 应类似：

```json
{
  "dependencies": {
    "@local/dsh-zotero-reader": "link:/absolute/path/to/dsh-zotero-reader"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "@local/dsh-zotero-reader"
      ]
    }
  }
}
```

`bundles` 里**必须**包含 `@local/dsh-zotero-reader`。

### 3.3 降级：手动安装（`dsh plugin` 不可用时）

1. 把本目录放到持久位置，例如 `/opt/dsh-plugins/zotero-reader`。
2. 让 Node 能解析到包名：

```bash
mkdir -p "$DSH_HOME/profiles/<profile>/node_modules/@local"
ln -s /opt/dsh-plugins/zotero-reader \
      "$DSH_HOME/profiles/<profile>/node_modules/@local/dsh-zotero-reader"
```

3. 在 profile 的 `cordis.patch.yml` 末尾追加：

```yaml
- insert:
    - id: zotero-reader
      name: "@local/dsh-zotero-reader"
      config:
        apiBase: http://127.0.0.1:23119
```

4. 重启 DSH。

> 与 §3.1 的区别：手动方式是「补丁层插入」，不依赖 `dsh.profile.bundles`。两种方式**不要同时用**，否则同一个 `id` 会被插入两次。

---

## 4. 配置

配置写在插件行 `config` 下。以 §3.1 安装时，在 profile 的 `cordis.patch.yml` 里按 `id` 覆盖（不需要改包内文件）：

```yaml
- id: zotero-reader
  name: "@local/dsh-zotero-reader"
  config:
    apiBase: http://127.0.0.1:23119
    maxPaperChars: 80000
```

| 字段 | 默认值 | 说明 |
|---|---|---|
| `apiBase` | `http://127.0.0.1:23119` | Zotero 本地 API 根地址 |
| `dataDir` | `~/Zotero` | Zotero 数据目录；`links.enclosure` 缺失时用于拼 PDF 路径，通常可省略 |
| `maxPaperChars` | `60000` | 单次分析送入模型的论文正文上限（字符） |
| `maxOutputTokens` | `4096` | 单次生成的最大输出 token |
| `requestTimeoutMs` | `15000` | 访问 Zotero 的超时 |
| `researchTimeoutMs` | `12000` | 访问 OpenAlex / GitHub 的超时 |
| `stateDir` | `$DSH_HOME/zotero-reader` | 本地笔记/归档的存放目录 |
| `stateFile` | 未设置 | 直接指定状态文件路径（优先于 `stateDir`） |
| `provider` | 未设置 | 强制指定模型 provider；留空则用 DSH 当前默认 |
| `model` | 未设置 | 强制指定模型 id；留空则用 DSH 当前默认 |

---

## 5. 验证

### 5.1 健康检查（无鉴权，便于诊断）

```bash
curl -s http://127.0.0.1:<port>/zotero-reader/health
```

期望：

```json
{
  "ok": true,
  "plugin": "zotero-reader",
  "apiBase": "http://127.0.0.1:23119",
  "stateFile": "…/.dsh/zotero-reader/state.json",
  "zotero": { "ok": true, "version": "7.x", "totalItems": 322, "libraryName": "我的文库" }
}
```

判读：

- `ok: false` 或 404 → Host 端没加载，检查 §3 的 bundle 列表并确认已重启。
- `zotero.ok: false` → Zotero 未启动或本地 API 未开启（§2.2）。

该端点不返回任何文献内容，只返回计数与版本。

### 5.2 Client 模块

```bash
curl -sN --max-time 3 http://127.0.0.1:<port>/plugins/events | head -1
```

在返回的 `graph.entries` 中应能找到 `"id":"@local/dsh-zotero-reader"`。

### 5.3 UI 入口

刷新页面后：

- 左侧栏「自动化任务」下方的「论文阅读」图标（在主区域打开）
- 右侧栏「＋」→「Zotero 论文阅读」（在聊天旁边打开）

点开后状态指示应为绿点；点击文献能读到 PDF。

### 5.4 功能自检

1. 打开任一篇有 PDF 的论文，翻页、缩放正常。
2. 选中一句话 → 出现浮动工具栏（色块 / 笔记 / 翻译 / 解释 / 术语表）。
3. 点「翻译」→ 弹出译文。
4. 「AI 分析」→「算法」→ 生成后应出现流程图。
5. 重新生成同一条分析 →「归档」页签应多出一条「自动」记录。

---

## 6. 使用

### 6.1 入口

- **左侧栏**：「自动化任务」下方的 `论文阅读` 图标 —— 在主区域打开阅读器
- **右侧栏**：`＋` → `Zotero 论文阅读` —— 在聊天旁边打开，可拖拽调整宽度

打开后是文库视图：左列分类，右列文献；顶部搜索与筛选。

### 6.2 阅读与标注

- 连续滚动，页码自动跟随；关闭后重开会回到上次位置。
- 选中文字后浮动工具栏：
  - 色块 → 立即高亮
  - 笔记 → 给选区写笔记
  - 翻译 → 就地译文弹层
  - 解释 → 跳「术语」页签，结合上下文解释
  - 术语表 → 把该段加入术语表（释义留空由你填）
- 点已有高亮可查看/编辑；Zotero 自带标注只读。
- **点击空白处**关闭选区工具栏、标注弹窗与翻译弹层；`Esc` 等效。

### 6.3 AI 分析

「AI 分析」页签，先选模型（会记住），再选任务：

| 任务 | 产出 |
|---|---|
| 总览 | 研究问题、方法 pipeline、贡献、结论、速读要点 |
| 创新点 | 已有方法 / 局限 / 本文做法 / 为何有效 |
| 实验设计 | 数据集、基线、指标、主结果、消融、威胁效度 |
| 结果分析 | 关键数字、提升幅度、有效/失效场景 |
| 算法 | 算法定位、步骤、复杂度、设计取舍，**并附流程图** |

下方「追问」框可自由提问（`Ctrl/⌘ + Enter` 提交）。

### 6.4 算法与流程图

「算法」任务要求模型在正文后附一个 JSON 代码块描述节点与边，阅读器校验后绘制 SVG：

- 节点按依赖深度自上而下，分支并排
- 起止胶囊、步骤圆角矩形、判断菱形、输入输出绿色
- 悬停看完整说明

模型输出不可信：缺块、JSON 损坏、悬空 id、成环、节点过多，都只会**退化为不画图**，正文照常显示。

### 6.5 背景与引用

- 「背景」：OpenAlex 的作者/机构/领域/相关论文 + GitHub 仓库（标题或摘要命中 ≥2 关键词才展示）+ AI 综述。
- 「引用」：参考文献与摘要（依次尝试 OpenAlex → Crossref → PDF 参考文献表 → arXiv 补摘要），可「在文库中搜索」该引用。

外部检索失败只显示空状态，不影响本地阅读。

### 6.6 归档

- **自动**：每次重新生成某条分析，被替换的旧版本自动进入归档。
- **手动**：「归档」页签 →「存档当前版本」，把分析 + 笔记 + 术语表整体快照。
- 每条可**展开预览 / 复制 / 恢复 / 删除**；「清理自动归档」只删自动条目。
- **恢复本身也会先归档当前版本**，所以恢复操作可反悔。

### 6.7 导出

标题栏的下载图标导出 Markdown：文献信息、划线笔记、Zotero 只读标注、术语表、已保存分析。

---

## 7. 数据与隐私

| 数据 | 去向 |
|---|---|
| Zotero 元数据 / 全文 / PDF | 只在 `127.0.0.1:23119` 与本地 Zotero storage 读取 |
| 划线 / 笔记 / 术语表 / 归档 | 只写 `$DSH_HOME/zotero-reader/state.json` |
| 论文正文节选 + 问题 | 发送给 **DSH 当前配置的模型**（唯一把论文内容外发的路径） |
| 标题 / DOI / 关键词 | 发送给 OpenAlex、Crossref、GitHub（用于背景与引用） |
| PDF 文件 | **不会**发送到任何外部服务 |

- 不写回 Zotero。
- 不内置任何 API Key；模型凭据由 DSH 管理。
- `/zotero-reader/health` 无鉴权，只返回计数与版本，不返回文献内容。

---

## 8. 架构

```
index.js                  Host 入口：装配服务、注册路由、注册 health
src/host/zotero.js        Zotero 本地 API 读取（文库/条目/全文/PDF/标注）
src/host/state.js         本地状态：划线、笔记、术语表、归档（原子写 JSON）
src/host/analysis.js      Prompt 组装、模型解析、流式生成
src/host/research.js      OpenAlex / Crossref / GitHub
src/host/routes.js        /api/zotero/* 精确路由
src/host/util.js          共享工具

src/client/entry.jsx      Client 注册：样式、语言、外部入口、右侧栏页签
src/client/contributions.js 插槽注册数据（入口位置；纯数据，可单测）
src/client/reader.jsx     文库 / 论文主界面、页签、归档面板接线
src/client/pdf.jsx        PDF.js 阅读器、选区、标注覆盖、翻译弹层
src/client/annotations.js 标注坐标换算（PDF 空间 → 页面比例）
src/client/panels.jsx     AI / 背景 / 引用 / 术语 / 笔记 / 归档面板
src/client/flowchart.js   流程图解析与布局（纯函数）
src/client/flowchart.jsx  流程图 SVG 渲染
src/client/markdown.jsx   安全 Markdown 渲染（不注入 HTML）
src/client/api.js         前端 HTTP 客户端
src/client/i18n.js        语言字典
src/client/styles.js      主题 token 样式
client.js                 预构建的浏览器 bundle（由 tools/build.mjs 生成）
```

**两半的分工**：Host 负责所有需要凭据或文件系统的操作；Client 只通过 `/api/zotero/*` 取数据。Client 不接触 Zotero，也不接触模型凭据。

**坐标注意**：Zotero 的 `annotationPosition.rects` 是 PDF 用户空间（左下原点、Y 向上），渲染时通过 PDF.js 的 `viewport.transform` 转成页面比例，以正确处理裁剪页与旋转页。

---

## 9. HTTP API

所有路由都在 `/api/zotero` 下，走 DSH 的鉴权浏览器通道（需要登录 cookie）。除 `analyze` 外均返回 JSON。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/status` | Zotero 连接状态 |
| GET | `/library?refresh=1` | 文库（顶层条目 + 分类） |
| GET | `/item?key=<itemKey>` | 条目详情（附件、标注、笔记） |
| GET | `/fulltext?key=<attachmentKey>` | Zotero 索引全文 |
| GET | `/pdf?key=<attachmentKey>` | PDF 字节，支持 `Range` |
| GET | `/pdf.worker.mjs` | PDF.js worker 资源 |
| GET | `/state?paperKey=<key>` | 该论文的本地状态 |
| POST | `/state` | `{ paperKey, patch }` 局部更新（页码、缩放） |
| POST | `/annotation` | `{ paperKey, action: add\|update\|delete, annotation?, id? }` |
| POST | `/glossary` | `{ paperKey, action: add\|update\|delete, entry?, id? }` |
| POST | `/archive` | `{ paperKey, action: list\|save\|restore\|delete\|clear, … }` |
| GET | `/analysis?paperKey=<key>` | 已保存分析 |
| POST | `/analyze` | `{ paperKey, task, question?, quote?, provider?, model? }` → SSE |
| GET | `/background?key=<key>` | 背景检索 |
| GET | `/citations?key=<key>` | 引用检索 |
| GET | `/models` | 可用 provider / model |
| POST | `/settings` | `{ provider, model }` |
| GET | `/export?key=<key>` | Markdown 导出 |

`/analyze` 的 SSE 事件：

```
data: {"type":"start","provider":"…","model":"…","paper":{…}}
data: {"type":"delta","text":"…"}
data: {"type":"done","content":"…","saved":true,"task":"…"}
data: {"type":"error","message":"…","code":"…"}
```

`task` 取值：`overview | innovation | experiments | results | algorithm | background | citations | terms | custom | explain | translate`。

其中 `explain` / `translate` 属于选区级操作，**不会**写入分析槽位。

---

## 10. 本地状态

`$DSH_HOME/zotero-reader/state.json`：

```jsonc
{
  "version": 1,
  "papers": {
    "<paperKey>": {
      "annotations": [ { "id": "…", "type": "highlight|note|underline", "page": 0,
                         "rects": [{ "x": 0.1, "y": 0.2, "w": 0.3, "h": 0.01 }],
                         "quote": "…", "note": "…", "color": "#ffd400" } ],
      "glossary": [ { "id": "…", "term": "…", "short": "…", "definition": "…", "page": 0 } ],
      "analyses": { "overview": { "content": "…", "model": "…", "updatedAt": "…" } },
      "archive": [ { "id": "…", "kind": "analysis|notes|glossary|workspace",
                     "task": "overview", "title": "…", "content": "…",
                     "automatic": true, "createdAt": "…" } ],
      "lastPage": 0,
      "zoom": 1
    }
  },
  "settings": { "provider": "…", "model": "…" }
}
```

- 本地标注坐标为 0..1 的页面比例。
- 归档上限 200 条，超出丢弃最旧。
- 写入为「临时文件 + rename」的原子替换。

---

## 11. 开发与构建

```bash
npm install          # 安装构建期依赖（esbuild、pdfjs-dist、react、react-dom）
npm run build        # 生成 client.js + assets/pdf.worker.min.mjs
```

构建做了什么：

1. `esbuild` 把 `src/client/entry.jsx` 打成 CommonJS（`react` 外置）；
2. `tools/wrap.mjs` 包进 `window.__ModuleLoader__.load({ id, factory(require) })` 信封；
3. 复制 `pdfjs-dist` 的 worker 到 `assets/`。

`client.js` 是**预构建产物**，已随包提供；只有改动前端源码时才需要重新构建。

---

## 12. 测试

### 包完整性（不需要 Zotero，建议安装前先跑）

```bash
npm run verify
```

校验：manifest 声明、每个 export 都能解析、Host 端能加载并注册全部路由、预构建 client bundle 的模块 id 正确、worker 与语言资源完整、以及**包内不含作者的绝对路径**。

### 单元测试（不需要 Zotero）

```bash
npm test
```

覆盖：标注坐标换算、流程图解析/布局、归档状态机、术语表、选区关闭、顶部布局预算，以及两个真实 DOM 测试（译文弹层与空白处关闭行为）。

### 集成测试（需要本地 Zotero 文库）

```bash
npm run test:integration
```

- 自动从你的文库挑「有 PDF 的论文」和「有标注的论文」，**不硬编码任何条目 key**。
- 可用 `ZR_TEST_PAPER=<itemKey>` 指定样本。
- 只会读取，不会修改 Zotero。

### 确认 Client 已加载

```bash
node tools/graph.mjs <DSH端口>
```

---

## 13. 排错

| 现象 | 原因 / 处理 |
|---|---|
| `/zotero-reader/health` 404 | Host 未加载。确认 `dsh.profile.bundles` 含包名，并**重启** DSH |
| health 中 `zotero.ok: false` | Zotero 未启动，或设置里未允许本地通信 |
| UI 里没有「论文阅读」 | Client 未加载。看 `/plugins/events` 是否含该包；刷新页面 |
| 打开论文报「找不到 PDF」 | 附件被移动/删除，或为链接文件且路径失效；在 Zotero 里重新定位 |
| 选不中文字 / 无文本层 | 扫描版 PDF，只能看图；分析与划线受限 |
| AI 报错「No DSH model provider」 | profile 未配置模型 |
| 背景 / 引用为空 | OpenAlex / GitHub 网络或额度问题，不影响本地功能 |
| 划线位置错乱 | 已按 PDF 坐标换算；若仍异常请提供该条目的 `annotationPosition` 采样 |
| 重复插件行 / 启动报重复 id | 同时用了 §3.1 和 §3.3；只保留一种 |

---

## 14. 已知限制

- 仅支持 **DSH Web** 形态（依赖 `connection` 与 `webServer`）。不能直接在普通浏览器打开，也不是独立应用。
- Zotero 本地 API **只读**，划线/笔记不会写回 Zotero。
- 扫描件无文本层时，全文分析、术语、选区均受限。
- 很新的论文在 OpenAlex 可能没有参考文献；会回退到 PDF 参考文献表。
- 流程图由模型结构化输出驱动，**不保证语义正确**；重要步骤请回原文核对。
- 单篇分析正文上限 `maxPaperChars`（默认 6 万字符），超长论文会被截断。

---

## 15. 许可与第三方

本插件以 **MIT** 许可发布，见 `LICENSE`。

| 组件 | 许可 | 用途 |
|---|---|---|
| [PDF.js](https://github.com/mozilla/pdf.js) | Apache-2.0 | PDF 渲染与文本层 |
| [React](https://react.dev/) | MIT | 由 DSH Client 提供，不重复打包 |
| [esbuild](https://esbuild.github.io/) | MIT | 仅构建期 |
| [jsdom](https://github.com/jsdom/jsdom) | MIT | 仅测试期 |

---

## Appendix: English quick start

1. Put this directory somewhere permanent.
2. `dsh plugin --profile <profile> add /absolute/path/to/dsh-zotero-reader`
3. Restart DSH.
4. Verify `GET /zotero-reader/health` returns `{"ok":true,…,"zotero":{"ok":true}}`.
5. In the Web UI, click the **论文阅读** icon in the left sidebar, directly below *Automation tasks* (or use **＋** in the right sidebar to dock it beside the chat).

Requirements: Zotero 7 running with the local API enabled (`http://127.0.0.1:23119`), and a working model configured in DSH. AI features send the selected paper text to that model; everything else stays local. The plugin never writes to Zotero.