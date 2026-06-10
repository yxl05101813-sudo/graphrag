# Graph RAG

基于 MinerU → LangExtract → Neo4j → Agent 的智能知识图谱问答系统。从非结构化文档中抽取实体和关系存入图数据库，通过 ReAct Agent 回答用户问题。

## 技术栈

| 层面 | 技术 |
|------|------|
| 文档解析 | MinerU Cloud API |
| 实体抽取 | LangExtract + DeepSeek Chat |
| 图数据库 | Neo4j AuraDB |
| LLM | DeepSeek Chat (OpenAI 兼容) |
| Agent | LangGraph ReAct |
| 后端 | FastAPI (Python) |
| 前端 | React 19 + TypeScript + Vite + Tailwind CSS v4 |

## 快速开始

### 环境要求

- Python 3.11+
- Node.js 20+
- Neo4j AuraDB 实例（免费版即可）

### 后端

```bash
cd backend
uv venv
source .venv/Scripts/activate   # Windows Git Bash
uv pip install -r requirements.txt
cp .env.example .env            # 编辑 .env 填入密钥
uvicorn api:app --host 0.0.0.0 --port 8000 --reload
```

### 前端

```bash
cd frontend
npm install
npm run dev
```

访问 http://localhost:5173

### 环境变量

在 `.env` 中配置以下字段（`.env` 不入 git）：

```
DEEPSEEK_API_KEY=sk-xxx
DEEPSEEK_BASE_URL=https://api.deepseek.com/v1
NEO4J_URI=bolt+ssc://xxxx.databases.neo4j.io
NEO4J_USERNAME=neo4j
NEO4J_PASSWORD=xxx
MINERU_TOKEN=eyJxxx
LANGExtract_PATH=/path/to/langextract-main
```

## 架构

```
用户上传文档 → MinerU 解析(Markdown) → LangExtract 抽取(实体+关系) → Neo4j 入库 → Agent 问答
```

### 流水线四阶段

| 阶段 | 输入 | 输出 |
|------|------|------|
| 解析 | PDF/Word/PPT/图片 | Markdown |
| 抽取 | Markdown | JSON (实体+关系) |
| 入库 | JSON | Neo4j 图 |
| 问答 | 自然语言问题 | Agent 回答 |

### API 端点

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
| GET | `/api/v1/uploads` | 上传历史 |

## 目录结构

```
rag/
├── backend/         # Python 后端（FastAPI + 流水线节点）
├── frontend/        # React 前端
├── docs/            # 设计文档与规范
├── test/            # 测试脚本与数据
├── .env             # 密钥（不入 git）
└── .gitignore
```
