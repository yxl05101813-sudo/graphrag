# Graph RAG 项目交接文档

## 1. 项目概述

Graph RAG 是一个**基于知识图谱的智能问答系统**。用户上传任意文档（PDF/Word/PPT 等），系统自动：
1. 解析文档为 Markdown（MinerU）
2. 用 LLM 抽取实体和关系（LangExtract）
3. 存入 Neo4j 图数据库
4. 通过 ReAct Agent 在图谱中搜索、推理并回答用户问题

**核心价值**：将非结构化文档转化为可查询、可推理的知识图谱。

---

## 2. 技术栈与选型理由

| 层面 | 技术 | 选型理由 |
|------|------|----------|
| **文档解析** | mineru-open-api (云端 API) | 比本地 `mineru` CLI 快几十倍（几秒 vs 数十分钟）；JWT 认证，开箱即用 |
| **实体抽取** | LangExtract (Google) + DeepSeek Chat | LangExtract 是专门的关系抽取库，比手写 prompt 更结构化；DeepSeek 性价比高 |
| **图数据库** | Neo4j AuraDB (免费版) | 原生图存储，Cypher 查询语言强大；免费版够用；bolt+ssc 协议直连 |
| **LLM** | DeepSeek Chat (via OpenAI 兼容 API) | 中文能力强，价格低，支持 function calling |
| **Agent 框架** | LangGraph (ReAct Agent) | LangChain 生态的 ReAct 实现，工具调用稳定 |
| **后端框架** | FastAPI (Python) | 异步支持，自动生成 OpenAPI 文档，类型安全 |
| **前端框架** | React 19 + TypeScript 6 + Vite 8 | 现代前端栈，HMR 极快，类型安全 |
| **样式** | Tailwind CSS v4 | 原子化 CSS，设计系统一致性强 |
| **图表** | 自定义 Canvas 力导向图 | 不引入 D3/ECharts 等重依赖，完全可控的力学模拟 |
| **图标** | lucide-react | 轻量，React 原生组件 |

---

## 3. 目录结构

```
rag/
├── .env                          # 所有密钥和连接信息（不入 git）
├── CLAUDE.md                     # 项目级 AI 助手指令
├── HANDOFF.md                    # 本文件 — 项目交接文档
├── start.ps1                     # Windows 一键启动脚本
├── plan.md                       # 前端后端集成任务清单（33/33 已完成）
│
├── backend/                      # Python 后端
│   ├── api.py                    # FastAPI 接口层（13 个端点）
│   ├── config.py                 # 配置管理（从 .env 读取）
│   ├── pipeline.py               # 四阶段流水线编排
│   ├── requirements.txt          # Python 依赖
│   └── nodes/                    # 流水线节点（规范1-5）
│       ├── mineru_parse.py       # 规范1：文档 → Markdown
│       ├── langextract_extract.py# 规范2：Markdown → 实体/关系
│       ├── neo4j_ingest.py       # 规范3：实体/关系 → Neo4j 图
│       ├── agent_query.py        # 规范4：问题 → ReAct Agent 回答
│       └── graph_query.py        # 图谱查询（搜索/统计/上传历史）
│
├── frontend/                     # React 前端
│   ├── index.html                # 入口 HTML
│   ├── vite.config.ts            # Vite 配置（含 /api 代理到 :8000）
│   ├── package.json              # 依赖：React 19, Tailwind 4, lucide-react
│   └── src/
│       ├── main.tsx              # ReactDOM.createRoot
│       ├── App.tsx               # 路由配置（7 个页面）
│       ├── index.css             # 设计系统（Tailwind + 品牌色）
│       ├── api/index.ts          # API 客户端（类型化 fetch 封装）
│       ├── context/UploadContext.tsx  # 上传状态机（跨页面持久化）
│       ├── layout/AppLayout.tsx  # 响应式布局（侧边栏 + 移动端 TabBar）
│       └── pages/
│           ├── Dashboard.tsx     # 仪表盘（健康检查 + 图谱统计）
│           ├── Upload.tsx        # 文档入库（拖拽上传 + 三阶段进度）
│           ├── Graph.tsx         # 知识图谱（Canvas 力导向图 + 搜索 + 节点详情）
│           ├── Query.tsx         # 智能问答（聊天界面 + 工具调用展示）
│           ├── History.tsx       # 上传历史（Document 节点列表）
│           ├── Settings.tsx      # 系统设置（连接状态 + 配置信息）
│           ├── Pipeline.tsx      # 一键流水线（上传 + 解析 + 问答）
│           └── Extract.tsx       # 手动抽取（文本 → 实体/关系）
│
├── docs/                         # 设计文档
│   ├── graph-rag-pipeline-spec.md    # 技术规范（6 个规范，1200+ 行）
│   ├── graph-rag-prd.md              # 产品需求文档
│   ├── graph-rag-web-prototype.md    # Web 原型设计
│   ├── langextract-io-spec.md        # LangExtract 接口规范
│   └── mineru-io-spec.md             # MinerU 接口规范
│
└── test/                         # 测试脚本与数据
    ├── test_input.pdf            # 测试用 PDF
    ├── test_*.py                 # 各节点独立测试脚本
    └── output/                   # 解析输出
```

---

## 4. 架构与数据流

```
浏览器 :5173                    后端 :8000                    外部服务
───────────                    ─────────                    ──────────
                               ┌──────────┐
  React App ──/api proxy──▶  │  api.py   │
                             │  (FastAPI) │
                             └────┬─────┘
                                  │
              ┌───────────────────┼───────────────────┐
              ▼                   ▼                   ▼
        ┌──────────┐      ┌────────────┐      ┌──────────┐
        │ 独立端点  │      │ pipeline.py│      │ 独立端点  │
        │ /parse   │      │ 四阶段编排  │      │ /graph/* │
        │ /extract │      └─────┬──────┘      │ /uploads │
        │ /ingest  │            │             │ /health  │
        │ /query   │            │             └──────────┘
        └────┬─────┘            │
             │        ┌─────────┼─────────┐
             │        ▼         ▼         ▼         ▼
             │   mineru_parse  langextract  neo4j  agent
             │      │            │          │       │
             │      ▼            ▼          ▼       ▼
             │   MinerU      DeepSeek     Neo4j   DeepSeek
             │   Cloud API   Chat API    AuraDB   Chat API
```

### 文档入库流程（3 阶段）
```
用户拖拽文件 → parse(file) → extract(markdown) → ingest(extractions, fileName)
                   │                │                    │
                   ▼                ▼                    ▼
              MinerU 云端      LangExtract+LLM      Neo4j: MERGE 节点
              返回 Markdown    返回实体+关系          + MERGE 关系
                                                     + 创建 Document 节点
                                                     + BELONGS_TO 边
```

### 问答流程（Agent）
```
用户提问 → ReAct Agent
              │
              ├─ search_graph(keyword)  →  Cypher CONTAINS 全文搜索
              │                             返回 [节点名, 类型, 关联数]
              │
              ├─ get_node_detail(name)  →  Cypher 节点属性 + 邻居查询
              │                             返回 {属性, 邻居列表}
              │
              └─ LLM 综合回答（中文）
```

---

## 5. 后端详解

### 5.1 配置管理 (`config.py`)
- 使用 `python-dotenv` 加载项目根目录的 `.env` 文件
- 提供 `get(key, default)` 辅助函数
- 导出 7 个常量：`DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, `LANGExtract_PATH`, `MINERU_TOKEN`

### 5.2 MinerU 解析 (`nodes/mineru_parse.py`)
- **输入**：文件路径（PDF/DOCX/PPTX/XLSX/PNG/JPG/TXT 等）
- **命令行**：`mineru-open-api flash-extract <file>`（120s 超时）
- **编码处理**：用 `capture_output=True` 二进制捕获 stdout，手动 `.decode('utf-8')` 避免 Windows GBK 编码问题
- **输出**：`{file_name, markdown_text, page_count, parse_time_ms}`
- **注意**：`flash-extract` 模式直接输出 Markdown 到 stdout，无分页信息，`page_count` 退化为 1

### 5.3 LangExtract 抽取 (`nodes/langextract_extract.py`)
- **输入**：Markdown 文本
- **LLM**：DeepSeek Chat，temperature=0.1
- **本体**：3 实体类型（Device/Fault/Solution）+ 2 关系类型（has_fault/solved_by）
- **Few-shot 示例**：气候变化 + CNN/ResNet 深度学习（跨领域通用）
- **Prompt 语言**：中文
- **输出**：`{document_id, extractions[], stats{entity_count, relation_count}}`
- **注意**：LangExtract 从 `LANGExtract_PATH` 动态加载，非 pip 安装

### 5.4 Neo4j 入库 (`nodes/neo4j_ingest.py`)
- **连接**：`bolt+ssc://` 协议（Neo4j AuraDB 免费版单实例，不支持集群路由）
- **节点写入**：`MERGE` 去重 — Device(name), Fault(description), Solution(action)
- **关系写入**：`MERGE` + `CONTAINS` 模糊匹配（跨文档同名实体可关联）
- **文档追踪**：
  - 每次入库创建 `Document` 节点（UUID、文件名、时间戳、实体/关系计数）
  - 实体节点通过 `BELONGS_TO` 边关联到 Document
  - `doc_id` 使用 `coalesce(d.doc_id, $doc_id)` 首次写入后保留
- **输出**：`{document_id, nodes_created{device, fault, solution, total}, relations_created{has_fault, solved_by, total}}`

### 5.5 Agent 查询 (`nodes/agent_query.py`)
- **框架**：LangGraph `create_react_agent`
- **工具**：
  1. `search_graph(keyword)` — 搜索整个知识图谱，返回匹配节点列表
  2. `get_node_detail(name)` — 获取节点属性 + 邻居（含关系方向）
- **工作流**：提取关键词 → 搜索 → 获取详情 → 综合回答
- **规则**：必须基于工具返回的真实数据回答，不编造信息
- **输出**：`{question, answer, tool_calls[{tool, args, result}], query_time_ms}`

### 5.6 图谱查询 (`nodes/graph_query.py`)
- `stats()` — 节点/关系/文档计数
- `get_all()` — 全图数据（力导向图渲染用）
- `search(query)` — 关键词搜索（CONTAINS 模糊匹配，LIMIT 20）
- `node_detail(name)` — 单节点属性 + 邻居列表（LIMIT 50）
- `list_uploads(limit)` — 上传历史列表（按时间倒序）
- `delete_upload(doc_id)` — 删除 Document 节点（DETACH DELETE，实体保留）
- 所有节点函数遵循统一返回格式：`{success, data | error}`

### 5.7 流水线编排 (`pipeline.py`)
- `run(file_path, question)` — 顺序执行 parse → extract → ingest → query
- 每步记录：状态（ok/error/skipped）、耗时、关键指标
- 前一步失败则后续全部 skipped
- 输出：`{file_name, pipeline_steps{}, total_time_ms, question, answer}`

### 5.8 API 端点列表 (`api.py`)

| 方法 | 路径 | 用途 |
|------|------|------|
| GET | `/api/v1/health` | 健康检查 |
| POST | `/api/v1/parse` | 文件解析 |
| POST | `/api/v1/extract` | 实体抽取 |
| POST | `/api/v1/ingest` | 图谱入库 |
| POST | `/api/v1/query` | Agent 问答 |
| POST | `/api/v1/pipeline` | 一键流水线 |
| GET | `/api/v1/graph/all` | 全图数据 |
| GET | `/api/v1/graph/stats` | 图谱统计 |
| GET | `/api/v1/graph/search` | 节点搜索 |
| GET | `/api/v1/graph/node` | 节点详情 |
| GET | `/api/v1/uploads` | 上传历史列表 |
| GET | `/api/v1/uploads/{id}` | 上传记录详情 |
| DELETE | `/api/v1/uploads/{id}` | 删除上传记录 |

---

## 6. 前端详解

### 6.1 路由结构 (`App.tsx`)
- 所有页面包裹在 `UploadProvider` 上下文中
- 共享 `AppLayout`（侧边栏 + 顶栏 + 底栏）

### 6.2 API 客户端 (`api/index.ts`)
- `request<T>()` 封装：120s 超时、AbortController 中断、JSON 解析、中文化错误提示
- 所有 API 函数强类型化，对应后端每个端点

### 6.3 上传状态机 (`context/UploadContext.tsx`)
- 状态：idle → parsing → extracting → ingesting → done/error
- `startUpload(file)` 自动执行三阶段并更新进度
- `reset()` 回到 idle
- 跨页面持久化（切换页面不丢失状态）

### 6.4 页面功能概览

| 页面 | 路由 | 核心功能 |
|------|------|----------|
| **仪表盘** | `/dashboard` | 系统健康状态（Neo4j/LLM/MinerU）；图谱统计卡片；快捷操作入口 |
| **文档入库** | `/upload` | 拖拽上传；三阶段进度动画（解析→抽取→入库）；结果展示；导航到图谱/问答 |
| **知识图谱** | `/graph` | Canvas 力导向图（自定义力学模拟）；拖拽平移；滚轮缩放；点击节点看详情；搜索栏；图例 |
| **智能问答** | `/query` | 聊天界面；建议问题；展开式工具调用卡片（search_graph/get_node_detail） |
| **上传历史** | `/history` | 历史上传列表（文件名、时间、计数）；删除按钮（实体保留）；跳转图谱 |
| **系统设置** | `/settings` | 只读展示连接信息；测试所有连接按钮 |
| **一键流水线** | `/pipeline` | 上传文件+输入问题；四阶段时间线；最终回答展示 |

### 6.5 知识图谱实现 (`pages/Graph.tsx`)
- **力学模拟**（`runSimulation`）：
  - 斥力：节点间平方反比力（600 × 冷却系数 / dist²）
  - 弹簧力：边约束为 85px 理想距离（0.006 强度）
  - 中心引力：所有节点向画布中心微小加速度（0.003）
  - 阻尼：0.8（每帧速度衰减）
  - 速度上限：4px/帧
- **渲染**：按需触发（`tick` 计数器），非持续动画循环，避免漂移
- **交互**：鼠标拖拽平移；滚轮缩放（0.15x ~ 3x）；点击节点查询详情
- **侧边栏**：搜索结果列表 / 节点详情（属性 + 邻居跳转）

### 6.6 设计系统 (`index.css`)
- 暖色调品牌色：画布 `#faf9f5`，主色 `#cc785c`，文字 `#141413`
- 节点颜色：概念蓝 `#3B82F6`，问题橙 `#F97316`，方案绿 `#10B981`
- CSS 变量：`--color-ink`, `--color-canvas`, `--color-primary` 等
- 自定义动画：fade-in, spin, pulse-ring

---

## 7. 关键设计决策

### 7.1 为什么用 `mineru-open-api` 而不是本地 `mineru` CLI？
本地版需要下载模型（数 GB）、本地推理，首次运行 10-30 分钟或直接卡住。云端 API 版几秒返回结果。JWT token 配置在 `.env` 的 `MINERU_TOKEN`。

### 7.2 为什么用 `bolt+ssc://` 而不是 `neo4j+ssc://`？
AuraDB 免费版是单实例，不支持集群路由。`neo4j+ssc` 会尝试集群路由查询，报 "Unable to retrieve routing information"。`bolt+ssc` 直连：`bolt+ssc://2c6da3fa.databases.neo4j.io`。

### 7.3 为什么用 UUID 作为 document_id？
前端传入文件名的原始字符（如 `维修手册.pdf`）可能重复。后端生成 UUID 保证唯一性，Document 节点的 `id` 字段存 UUID，`file_name` 存原始文件名。

### 7.4 为什么 Document 节点和 BELONGS_TO 关系？
之前的方案只在实体节点上存 `doc_id` 字符串属性，无法列出上传历史，无法删除单个上传记录。现在 Document 节点承载完整元数据，删除时 DETACH DELETE 只删 Document + BELONGS_TO，实体节点保留（可能被其他文档引用）。

### 7.5 为什么自定义 Canvas 力导向图？
不引入 D3.js 或 ECharts 重依赖。自定义力学模拟完全可控：
- 斥力 + 弹簧 + 中心引力 + 阻尼 + 速度限制
- 按需渲染（`tick` 计数器驱动），非持续动画循环
- ref 存图数据 / camera 状态，避免 React 重渲染循环
- 之前出现"图谱一直往下漂"的 bug，原因是持续 `requestAnimationFrame` 导致每帧重绘积累误差

### 7.6 为什么前端用 `requestAnimationFrame` 但只渲染一帧？
之前的实现是 `rAF` 持续循环（`animate()` 递归调用自身），每帧都重绘导致视觉漂移和 CPU 浪费。现在只在 camera 状态变化、数据加载、窗口 resize 时触发单帧渲染。

### 7.7 为什么上传用 React Context 而不是页面本地 state？
用户反馈"上传中切到别的页面，回来就没了"。Context 在路由切换时保持状态不丢失。但刷新页面仍然丢失——所以又做了 History 页面从 Neo4j 读取持久化的上传记录。

---

## 8. 环境搭建

### 前置条件
- Python 3.11+ (推荐用 `uv` 管理虚拟环境)
- Node.js 20+
- Neo4j AuraDB 实例（免费版即可）

### 后端启动

```bash
cd backend
uv venv
source .venv/Scripts/activate   # Windows Git Bash
# 或 .venv\Scripts\activate    # Windows CMD
uv pip install -r requirements.txt
uvicorn api:app --host 0.0.0.0 --port 8000 --reload
```

### 前端启动

```bash
cd frontend
npm install
npm run dev     # Vite 开发服务器 :5173
```

### 一键启动（Windows PowerShell）
```powershell
.\start.ps1
```

### `.env` 必需配置
```
DEEPSEEK_API_KEY=sk-xxx
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
NEO4J_URI=bolt+ssc://xxxx.databases.neo4j.io
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=xxx
MINERU_TOKEN=eyJxxx
LANGExtract_PATH=C:\Users\...\langextract-main
```

### 验证启动成功
```bash
curl http://localhost:8000/api/v1/health
# 预期: {"success":true,"data":{"status":"healthy","checks":{"neo4j":"connected","llm":"available"}}}
curl http://localhost:5173
# 预期: 200 (返回 HTML)
```

---

## 9. 已知问题和注意事项

1. **Windows GBK 编码**：`subprocess.run` 在中文 Windows 上默认用 GBK 解码 stdout。如果 CLI 工具输出 UTF-8，必须用二进制捕获 (`capture_output=True`，不加 `text=True`) 再手动 `.decode('utf-8')`。

2. **mineru-open-api 需要先安装**：`pip install mineru-open-api`，需要 `MINERU_TOKEN` 环境变量。

3. **LangExtract 导入路径**：不是 pip 包，从 `LANGExtract_PATH` 指向的本地目录动态加载。路径指向 `langextract-main` 目录。

4. **Neo4j Document 标签**：清空数据库后首次查询会报 "label does not exist" 警告，不影响功能，上传第一个文档后标签自动创建。

5. **关系匹配精度**：`neo4j_ingest.py` 中 `HAS_FAULT` 和 `SOLVED_BY` 用 `CONTAINS` 模糊匹配。这意味着不同文档中语义相近的实体可能被关联到一起——这是有意为之的设计，使得知识图谱可以跨文档整合。

6. **图谱空边问题**：上传文档后可能出现 22 个节点、0 条边的情况。这是 LangExtract 抽取时没有识别到足够的关系。调整 `langextract_extract.py` 的 temperature 或 few-shot 示例可能改善。

7. **Vite 必须在 frontend 目录启动**：从其他目录 `npx vite` 会找不到 `index.html`，导致 404。

---

## 10. 可扩展方向

- **分页**：`list_uploads` 和 `get_all` 目前有固定 LIMIT，大量文档时需要分页
- **图谱按文档筛选**：前端可添加文档下拉筛选，Graph 页面只展示指定文档的节点（通过 `BELONGS_TO` 过滤）
- **批量上传**：支持一次上传多个文件
- **关系类型扩展**：当前只有 `HAS_FAULT` 和 `SOLVED_BY`，可扩展更多自定义关系
- **向量检索**：用 embedding + 向量相似度替代/补充关键词搜索
- **文档去重**：基于文件 hash 或内容相似度避免重复入库
- **用户认证**：多用户场景下按用户隔离数据和上传记录
