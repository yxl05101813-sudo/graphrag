# CLAUDE.md

## 项目概述

Graph RAG 项目：基于 MinerU → LangExtract → Neo4j → Agent 的智能问答流水线。
从非结构化文档中抽取实体/关系存入图数据库，通过 ReAct Agent 回答用户问题。

## 目录结构

```
rag/
├── backend/            # 后端代码（Python 流水线 + API）
├── frontend/           # 前端代码（UI）
├── docs/               # 规范文档 + 接口约定
├── test/               # 测试脚本与测试数据
├── .env                # 所有密钥和连接信息（不入 git）
└── .gitignore
```

## 强制规则

### 1. 密钥管理

所有 API Key、数据库密码、连接 URI 等敏感信息**必须**写入 `.env` 文件，代码中通过 `os.getenv()` 或 `python-dotenv` 读取。绝不在代码中硬编码密钥。

需要纳入 `.env` 的字段：

- `DEEPSEEK_API_KEY` — LLM API 密钥
- `DEEPSEEK_BASE_URL` — LLM API 端点
- `NEO4J_URI` — Neo4j 数据库连接 URI
- `NEO4J_USERNAME` — Neo4j 用户名
- `NEO4J_PASSWORD` — Neo4j 密码
- `LANGExtract_PATH` — LangExtract 库本地路径（当前为 `C:\Users\Lenovo\Desktop\💻 项目\langextract-main`）

### 2. 虚拟环境

每次启动必须使用 `uv` 创建虚拟环境：

```bash
cd backend
uv venv
source .venv/Scripts/activate   # Windows
uv pip install -r requirements.txt
```

### 3. 后端代码在 backend/，前端代码在 frontend/

后端流水线模块（体现规范1-5 的节点）：

- `backend/nodes/mineru_parse.py` — 规范1：PDF/docx → Markdown
- `backend/nodes/langextract_extract.py` — 规范2：Markdown → JSON
- `backend/nodes/neo4j_ingest.py` — 规范3：JSON → Neo4j 图
- `backend/nodes/agent_query.py` — 规范4：用户问题 → Agent 回答
- `backend/pipeline.py` — 规范5：串联四节点流水线
- `backend/api.py` — FastAPI 接口层

## 已完成的测试验证

- MinerU 解析：已验证 Markdown 输出
- LangExtract 抽取：已验证 Device/Fault/Solution/has\_fault/solved\_by 五类抽取
- Neo4j 写入：已验证 MERGE 节点 + MERGE 关系（3 节点 + 2 关系）
- Agent 查询：已验证 query\_device Cypher 查询 + ReAct Agent 回答
- 端到端流水线：16/16 验证通过

详见 `docs/graph-rag-pipeline-spec.md`
