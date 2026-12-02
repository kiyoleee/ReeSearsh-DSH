# ReeSearsh-DSH

面向科研工作流的两个 DSH 插件：一个把「计划 → 执行 → 复盘」串起来的**计划本**，一个把本地 Zotero 文库变成可阅读、可标注、可 AI 分析的**论文阅读**工作台。

| 目录 | 包名 | 形态 | 一句话 |
| --- | --- | --- | --- |
| [`Planner/`](Planner/README.md) | `@local/dsh-planner` | Bundle + Host + Web Client | 日历为核心的研究与任务管理：今日工作台、任务、课题 + Markdown 进度、手动日报、周/月计划与周报月报、设置与备份 |
| [`Zpaper/`](Zpaper/README.md) | `@local/dsh-zotero-reader` | Bundle + Host + Web Client | 本地 Zotero 文库浏览、PDF 阅读与划线笔记、划词翻译、术语表、论文/算法分析与流程图、背景检索、引用归纳、归档导出 |

两个插件互相独立，可以只装其中一个。界面中文优先，跟随 DSH 的语言设置切换中/英。

---

## 1. 环境要求

- **DSH 桌面版（含 Web GUI）**：插件通过 `ctx.connection.fetch` 注册 HTTP 路由、用 `ctx.webServer` 注册健康检查，因此必须是带 Web 形态的 DSH。本仓库在 Windows + DSH desktop 上开发与实测。
- **Node.js ≥ 20**：仅在自行构建/跑测试时需要；只安装使用则依赖 DSH 自带的 pnpm 即可。
- **Zotero 7**（仅论文阅读插件）：需要开启「允许其他应用程序与 Zotero 通信」，本地 API 默认在 `http://127.0.0.1:23119`。
- **一个可用的 DSH 模型**（可选）：用于 AI 分析与周报润色；没有配置模型时，其余功能照常可用。

---

## 2. 安装

### 方式 A：插件管理器（推荐）

```bash
dsh plugin --profile <profile> add <本仓库某个插件的绝对路径>
```

例如：

```bash
dsh plugin --profile desktop add /path/to/ReeSearsh-DSH/Planner
dsh plugin --profile desktop add /path/to/ReeSearsh-DSH/Zpaper
```

该命令会把包加入 profile 依赖、执行安装，并把包名写入 `dsh.profile.bundles`；每个包自带的 `cordis.patch.yml` 会在启动时插入自己的插件行，**不需要手改 profile 补丁**。

装完后**必须重启 DSH**：Host 端代码只在进程启动时加载。

### 方式 B：手动 link（`dsh plugin add` 不可用时的降级路径）

编辑 DSH profile 的 `package.json`（默认位于 `$DSH_HOME/profiles/<profile>/package.json`）：

```jsonc
{
  "dependencies": {
    "@local/dsh-planner": "link:/path/to/ReeSearsh-DSH/Planner",
    "@local/dsh-zotero-reader": "link:/path/to/ReeSearsh-DSH/Zpaper"
  },
  "dsh": {
    "profile": {
      "bundles": [
        // …profile 原有的 bundle，保持顺序不动…
        "@local/dsh-planner",
        "@local/dsh-zotero-reader"
      ]
    }
  }
}
```

然后在 profile 目录执行 `pnpm install`，并重启 DSH。

### 方式 C：计划本自带的安装脚本

```powershell
node Planner/tools/install-profile.mjs            # 写入 profile 并执行 pnpm install
node Planner/tools/install-profile.mjs --dry-run  # 只打印将要写入的内容
```

可用环境变量覆盖本机差异：`DSH_HOME`、`DSH_PROFILE_DIR`、`DSH_PNPM`。

> 构建产物 `client.js`（浏览器端）已随仓库提供，clone 后无需先构建即可安装；改动客户端代码后再运行各自的 `build` 脚本重新生成。

---

## 3. 验证安装

先拿到 DSH 本次启动的地址（形如 `http://127.0.0.1:<port>`，端口每次启动都可能不同，以 DSH 窗口显示的为准）。

```powershell
# 计划本：返回 200 且带 counts 说明宿主已挂载
node Planner/tools/health-check.mjs http://127.0.0.1:<port>

# 论文阅读：返回 ok:true（其中的 zotero.ok 表示 Zotero 本地 API 是否可达）
curl.exe http://127.0.0.1:<port>/zotero-reader/health
```

两侧还会出现在 `/plugins/events`（SSE）的 `graph.entries` 中，条目名为包名。

**装了却没生效**：Host 插件不会热加载，只关窗口可能只是收进后台。请完全退出 DSH（任务管理器确认没有 `DeepSeek Harness` 进程）后重新打开。计划本另提供 `Planner/tools/boot-probe.mjs`，可以在**不重启应用**的前提下，用 DSH 自带的 loader 完整挂载一遍 profile 并打印激活日志。

---

## 4. 使用

### 4.1 计划本

第一次使用（约 2 分钟）：

1. **研究课题** → 新建课题 → 选择你已有的 Markdown 文件夹（或新建空目录后用「初始化建议结构」生成 `README.md`、`progress.md`、`research-notes.md`、`experiments.md`）→ 设为「当前重点」。
2. **日历** → 新建常规计划（每天读文献、每周组会…）与本周临时任务；月/周/日三种视图都能直接加任务。
3. **周报月报 → 计划视图** → 写本周/本月目标与目标清单（勾选是自评，与任务状态分开统计）。
4. 之后每天在**今日工作台**：勾状态、写执行备注、写**日报**（日报只能手写，插件不会代写）。
5. **周报月报 → 复盘视图** → 汇总生成（只依据已记录的日志与备注，可选模型润色，失败自动退回）→ 编辑保存（保留数据快照）→ 导出 Markdown。
6. **设置** → 迁移存储位置、导出备份 JSON、从备份恢复。

数据模型与接口契约见 [`Planner/docs/architecture.md`](Planner/docs/architecture.md)。

### 4.2 论文阅读

1. 启动 Zotero 7：**设置 → 高级** → 勾选「允许其他应用程序与 Zotero 通信」。
2. 打开 DSH 侧栏的「论文阅读」图标（右侧栏「＋」中另有「Zotero 论文阅读」面板）。
3. 浏览文库（分类树 / 搜索 / 按类型或「有 PDF」筛选）→ 打开 PDF。
4. 阅读时：五色高亮、选区笔记、整页笔记、划词翻译、AI 解释、术语表；PDF.js 连续滚动、缩放、记忆阅读位置。
5. 分析：论文分析（总览/创新点/实验设计/结果）、算法分析（结构化节点 + SVG 流程图）、背景检索（OpenAlex / GitHub）、引用归纳（OpenAlex / Crossref + PDF 参考文献表）。
6. 归档与导出：重新生成分析时自动保留旧版本；一键导出 Markdown（文献信息 + 笔记 + Zotero 标注 + 术语表 + 已保存分析）。

安装细节、配置项与 API 见 [`Zpaper/README.md`](Zpaper/README.md)。

---

## 5. 数据与隐私

| 内容 | 位置 |
| --- | --- |
| 计划本状态（课题/计划/任务/日报/周月计划/报告/设置） | `$DSH_HOME/planner/state.json`（原子写入；迁移与恢复都会保留旧文件副本） |
| 计划本的课题进度、Markdown 笔记 | **你自己选择的课题文件夹**，插件不强制目录结构 |
| 论文阅读的划线/笔记/术语表/归档 | `$DSH_HOME/zotero-reader/state.json` |
| PDF 与文献元数据 | 本地 Zotero 文库，只通过 `127.0.0.1:23119` 的本地 API 读取 |
| 备份导出 | 纯 JSON，由你自行保存 |

- 两个插件都**不含遥测**，不会向第三方上传数据；涉及网络的功能（AI 分析、背景检索、引用归纳）只访问你在 DSH 里配置的模型服务与 OpenAlex / Crossref / GitHub 公共接口，且由你主动触发。
- 日报、周报、月报只依据已记录的内容生成，不会自动补写或推测成果。
- 本仓库不含任何个人路径、账号、令牌或本地状态文件：所有机器相关的路径都通过环境变量或 `$DSH_HOME` 推导（`DSH_HOME`、`DSH_PROFILE_DIR`、`DSH_PNPM`、`DSH_INSTALL_ANCHOR`、`CHROME_PATH`、`PYTHON`）。

---

## 6. 仓库结构

```
ReeSearsh-DSH/
├── Planner/                 计划本
│   ├── index.js             Host 入口（注册 /api/planner/* 与 /planner/health）
│   ├── client.js            浏览器端构建产物
│   ├── src/host/            状态、重复规则、议程、报告、课题 Markdown、路由
│   ├── src/client/          外壳、7 个页面、组件、i18n、样式
│   ├── test/                宿主测试 + jsdom 集成测试 + 预览数据
│   ├── tools/               构建、校验、健康检查、激活探针、安装脚本
│   └── docs/architecture.md 数据模型与接口契约
└── Zpaper/                  论文阅读
    ├── index.js / client.js Host 与浏览器端入口
    ├── src/host/            Zotero 读取、PDF 服务、AI 分析、状态
    ├── src/client/          PDF 阅读器、面板、流程图、术语表
    ├── assets/              PDF.js worker 等运行时资源
    └── tools/               构建、校验与测试
```

每个子目录保留自己的 `README.md` 与 `LICENSE`。

---

## 7. 开发

```powershell
# 计划本
cd Planner
npm install
npm run build                 # 打包 src/client/entry.jsx → client.js
npm test                      # 宿主 30 项 + jsdom 集成 39 项
npm run check                 # i18n 覆盖/对称、主题变量、包结构与导出校验
node tools/health-check.mjs <url>   # 运行态自检（不传 URL 会提示用法）
npm run preview               # 用无头 Chrome 生成各页面截图（需允许浏览器进程）

# 论文阅读
cd ../Zpaper
npm install
npm run build
npm test                      # 单元与 DOM 测试
npm run test:integration      # 宿主/分析/标注几何等集成测试
npm run verify
```

---

## 8. 常见问题

- **健康检查 404**：要么 DSH 没重启（Host 代码只在启动时加载），要么 bundle 未组合（确认包名已写入 profile 的 `dsh.profile.bundles`）。
- **健康检查 200 但没有界面**：浏览器端模块由 DSH 的插件客户端加载；重启后仍未出现时，检查 `/plugins/events` 列出的是否是当前包名。
- **`dsh plugin add` 被禁用**：改用第 2 节的**方式 B**，只改 profile 的依赖与 bundles。
- **Zotero 连接失败**：确认 Zotero 7 正在运行、`http://127.0.0.1:23119/api/users/0/items/top?limit=1` 返回 200、高级设置里允许其他应用通信。
- **AI 功能不可用**：当前 profile 未配置模型；阅读、标注、笔记等本地功能不受影响。
- **端口对不上**：DSH 每次启动的端口可能不同，以窗口里显示的 URL 为准，或给健康检查脚本传 `DSH_WEB_URL`。

---

## 9. 许可

MIT，见 [`LICENSE`](LICENSE)；两个插件目录内各自的 `LICENSE` 同时保留。
