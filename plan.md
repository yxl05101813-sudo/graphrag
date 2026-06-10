# Graph RAG 前后端联调计划

> 创建时间：2026-06-10

## 一、后端 API 现状

| 方法 | 端点 | 说明 |
|------|------|------|
| GET | `/api/v1/health` | 健康检查 → Neo4j + LLM + MinerU 状态 |
| POST | `/api/v1/parse` | 文档解析 → 文件 → Markdown |
| POST | `/api/v1/extract` | 实体抽取 → 文本 → 实体/关系 |
| POST | `/api/v1/ingest` | 图谱入库 → JSON → Neo4j |
| POST | `/api/v1/query` | Agent 问答 → 问题 → 答案 + 工具调用 |
| POST | `/api/v1/pipeline` | 一键流水线 → 文件+问题 → 4阶段+答案 |
| GET | `/api/v1/graph/stats` | ~~图谱统计 → 节点/关系数量~~ ✅ 已新增 |
| GET | `/api/v1/graph/search?q=` | ~~节点搜索~~ ✅ 已新增 |
| GET | `/api/v1/graph/node?name=` | ~~节点详情 + 邻居~~ ✅ 已新增 |

## 二、页面对接方案

### 2.1 可对接页面

#### Dashboard（`/dashboard`）
- ~~[x] 系统状态 → `GET /api/v1/health`~~ ✅ 已对接
- [ ] 统计卡片（文档数/实体数/关系数/问答次数）→ **(未开放)** 后端无统计 API
- [ ] 最近文档列表 → **(未开放)** 后端无历史 API

#### Upload（`/upload`）
- ~~[x] 文件拖拽上传 → `POST /api/v1/parse` (FormData)~~ ✅ 已对接
- ~~[x] 展示真实 parse_time_ms、page_count、markdown_text~~ ✅ 已对接

#### Extract（`/extract`）
- ~~[x] 实体抽取 → `POST /api/v1/extract`~~ ✅ 已对接
- ~~[x] 写入 Neo4j → `POST /api/v1/ingest`~~ ✅ 已对接

#### Query（`/query`）
- ~~[x] 智能问答 → `POST /api/v1/query`~~ ✅ 已对接
- ~~[x] 工具调用卡片 → 展示 tool_calls (name/args/result)~~ ✅ 已对接

#### Pipeline（`/pipeline`）
- ~~[x] 一键流水线 → `POST /api/v1/pipeline` (FormData: file + question)~~ ✅ 已对接

#### Settings（`/settings`）
- ~~[x] 测试连接 (Neo4j + LLM) → `GET /api/v1/health`~~ ✅ 已对接

#### Graph（`/graph`）~~→ 整体标记（未开放）~~ ✅ 已开放
- ~~新增 3 个后端 API：stats / search / node~~ ✅
- ~~前端：搜索 → 选节点 → SVG 可视化 + 邻居详情~~ ✅

### 2.2 标记"（未开放）"页面

#### History（`/history`）→ 整体标记（未开放）
- 后端无历史记录 API
- 保留 UI 框架，表格区域标注（未开放）

#### Dashboard 统计区域 → 部分标记（未开放）
- 统计卡片（文档数/实体数/关系数/问答数）→ （未开放）
- 最近文档列表 → （未开放）

## 三、实施步骤

### Step 1：创建 API 层 ~~✅ 已完成~~
- ~~**文件**：`src/api/index.ts`~~
- ~~封装 base URL，导出 9 个 API 函数 + TypeScript 类型~~

### Step 2：配置 Vite 代理 ~~✅ 已完成~~
- ~~**文件**：`vite.config.ts`~~
- ~~`proxy: { '/api': { target: 'http://localhost:8000' } }`~~

### Step 3：对接页面 ~~✅ 已完成~~
1. ~~Upload → `parse` API~~ ✅
2. ~~Extract → `extract` + `ingest` API~~ ✅
3. ~~Query → `query` API~~ ✅
4. ~~Pipeline → `pipeline` API~~ ✅
5. ~~Dashboard → `health` API~~ ✅
6. ~~Settings → `health` API~~ ✅
7. ~~Graph → 新增 3 个 API + 前端对接~~ ✅
8. ~~History → 标记（未开放）~~ ✅

### Step 4：联调验证 ~~✅ 已完成~~
- ~~启动后端 `uvicorn backend.api:app --port 8000`~~
- ~~启动前端 `npm run dev`~~
- ~~TypeScript build 通过~~

## 四、文件变更清单

| 操作 | 文件 |
|------|------|
| ~~新建~~ | ~~`frontend/src/api/index.ts`~~ ✅ |
| ~~修改~~ | ~~`frontend/vite.config.ts`~~ ✅ |
| ~~修改~~ | ~~`frontend/src/pages/Dashboard.tsx`~~ ✅ |
| ~~修改~~ | ~~`frontend/src/pages/Upload.tsx`~~ ✅ |
| ~~修改~~ | ~~`frontend/src/pages/Extract.tsx`~~ ✅ |
| ~~修改~~ | ~~`frontend/src/pages/Query.tsx`~~ ✅ |
| ~~修改~~ | ~~`frontend/src/pages/Pipeline.tsx`~~ ✅ |
| ~~修改~~ | ~~`frontend/src/pages/Graph.tsx`~~ ✅ |
| ~~修改~~ | ~~`frontend/src/pages/History.tsx`~~ ✅ |
| ~~修改~~ | ~~`frontend/src/pages/Settings.tsx`~~ ✅ |
| ~~新建~~ | ~~`backend/nodes/graph_query.py`~~ ✅ 新增 |
| ~~修改~~ | ~~`backend/api.py`~~ ✅ 新增 3 个 graph 端点 |
| ~~修改~~ | ~~`frontend/src/api/index.ts`~~ ✅ 新增 graph 类型+函数 |
