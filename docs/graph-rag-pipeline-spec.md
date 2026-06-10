# Graph RAG 流水线规范

> 基于 2026-06-10 完整流水线测试结果编写。
> 测试环境：Windows 11, Python 3.12, Neo4j AuraDB (free tier), DeepSeek Chat API, LangExtract 1.5.0, MinerU 2.5+

---

## 【规范1】MinerU 解析节点

### 输入格式

| 字段 | 类型 | 说明 |
|------|------|------|
| `file_path` | `string` | 文件路径，支持以下格式 |

**支持的文件格式：**

| 类别 | 扩展名 | 处理方式 |
|------|--------|----------|
| PDF（普通） | `.pdf` | Auto/Hybrid 引擎直接解析 |
| 图片 | `.png` `.jpg` `.jpeg` `.webp` `.bmp` `.tiff` | 内存中转单页 PDF 后解析 |
| Word | `.docx` | Office 独立后端解析 |
| PowerPoint | `.pptx` | Office 独立后端解析 |
| Excel | `.xlsx` | Office 独立后端解析 |

### 输出格式

| 字段 | 类型 | 说明 |
|------|------|------|
| `markdown_text` | `string` | Markdown 格式的解析结果 |

### 输出示例

**输入**（`test.txt` / 模拟 PDF）：3 行中文 IT 运维日志。

**输出**（Markdown 文本）：

```
设备名称：服务器X
故障现象：CPU温度超过90度，服务器自动关机
解决方案：清理风扇灰尘并更换散热硅脂
```

**真实 MinerU 输出示例**（来自 `test_input.pdf` 解析，含表格和公式）：

```markdown
# 自然语言处理技术发展综述

近年来，自然语言处理（NLP）技术取得了突破性进展。从传统的规则方法
到基于深度学习的预训练模型，NLP领域经历了数次范式转移。

<table>
<tr><td>模型</td><td>参数量</td><td>发布年份</td></tr>
<tr><td>BERT</td><td>340M</td><td>2018</td></tr>
<tr><td>GPT-3</td><td>175B</td><td>2020</td></tr>
</table>

Transformer架构的核心公式为：

$$Attention(Q,K,V) = softmax(\frac{QK^T}{\sqrt{d_k}})V$$

基于图检索增强生成（GraphRAG）的方法通过引入外部知识图谱，
显著提升了问答系统的准确性和可解释性...
```

### 边界情况处理

| 文档类型 | 处理方法 | 注意事项 |
|----------|----------|----------|
| **普通 PDF**（文字层存在） | Auto 模式，直接提取文本 | 主流场景，速度快 |
| **扫描件 PDF**（纯图片） | OCR 模式（`-m ocr`），先 OCR 识别再提取 | 需指定语言 `-l ch`，速度慢，可能有识别错误 |
| **混合 PDF**（文字+图片） | Hybrid 模式（默认 `-b hybrid-auto-engine`） | 自动判断每页用文字提取还是 OCR |
| **含大量公式的 PDF** | 开启公式解析（`-f true`，默认开启） | 输出 LaTeX 格式，附带截图回退 |
| **含复杂表格的 PDF** | 开启表格解析（`-t true`，默认开启） | 输出 HTML `<table>`，附带截图回退 |
| **多列/分栏文档** | 自动检测版面布局 | 少数极端版式可能需要人工检查 |

### CLI 命令

```bash
# 普通 PDF
mineru -p document.pdf -o output/

# 扫描件（强制 OCR + 中文）
mineru -p scanned.pdf -o output/ -m ocr -l ch

# 纯文本输出（不含图片/表格/图表）
mineru -p document.pdf -o output/ --make-mode nlp_markdown
```

---

## 【规范2】LangExtract 抽取节点

### 输入格式

| 字段 | 类型 | 说明 |
|------|------|------|
| `text` | `string` | MinerU 输出的 Markdown 文本 |

### 输出格式

| 字段 | 类型 | 说明 |
|------|------|------|
| `jsonl_string` | `string` | 每行一个 JSON 对象，包含 `document_id`、`text`、`extractions` 数组 |

### 输出 Schema

```typescript
// 顶层对象（每行一个文档）
interface AnnotatedDocument {
  document_id: string;    // 文档唯一标识（UUID）
  text: string;           // 原始输入文本
  extractions: Extraction[];
}

// 单个抽取结果（实体或关系）
interface Extraction {
  extraction_class: string;                    // 类别名，如 "Device" | "Fault" | "Solution" | "has_fault" | "solved_by"
  extraction_text: string;                     // 源文本中的原文字符串
  extraction_index: number | null;             // 抽取序号
  group_index: number | null;                  // 分组索引
  description: string | null;                  // 补充描述
  attributes: Record<string, string> | null;   // 附加属性，见下方各实体/关系定义
  char_interval: {                             // 源文本字符区间
    start_pos: number;
    end_pos: number;
  } | null;
  alignment_status:                            // 对齐状态
    | "match_exact"
    | "match_greater"
    | "match_lesser"
    | "match_fuzzy"
    | null;
}
```

**实体类型 attributes 定义：**

| extraction_class | attributes 必需字段 | attributes 可选字段 |
|------------------|---------------------|---------------------|
| `Device` | `name` (设备名称) | — |
| `Fault` | — | `device` (所属设备), `cause` (故障原因) |
| `Solution` | — | `action` (解决动作), `result` (处理结果) |

**关系类型 attributes 定义：**

| extraction_class | attributes 必需字段 | 含义 |
|------------------|---------------------|------|
| `has_fault` | `from` (设备名), `to` (故障描述) | 设备 → 故障 |
| `solved_by` | `from` (故障描述), `to` (解决方案描述) | 故障 → 解决方案 |

### 输出示例

**输入文本：**
```
设备名称：服务器X
故障现象：CPU温度超过90度，服务器自动关机
解决方案：清理风扇灰尘并更换散热硅脂
```

**输出 JSONL**（单行即单文档，格式化展示）：

```json
{
  "document_id": "doc_a1b2c3d4",
  "text": "设备名称：服务器X\n故障现象：CPU温度超过90度，服务器自动关机\n解决方案：清理风扇灰尘并更换散热硅脂",
  "extractions": [
    {
      "extraction_class": "Device",
      "extraction_text": "服务器X",
      "extraction_index": 1,
      "group_index": 0,
      "description": null,
      "attributes": {
        "name": "服务器X"
      },
      "char_interval": {
        "start_pos": 5,
        "end_pos": 9
      },
      "alignment_status": "match_exact"
    },
    {
      "extraction_class": "Fault",
      "extraction_text": "CPU温度超过90度，服务器自动关机",
      "extraction_index": 2,
      "group_index": 1,
      "description": null,
      "attributes": {
        "device": "服务器X",
        "cause": "散热不良"
      },
      "char_interval": {
        "start_pos": 15,
        "end_pos": 31
      },
      "alignment_status": "match_exact"
    },
    {
      "extraction_class": "Solution",
      "extraction_text": "清理风扇灰尘并更换散热硅脂",
      "extraction_index": 3,
      "group_index": 2,
      "description": null,
      "attributes": {
        "action": "清洁和更换散热材料",
        "result": "温度下降"
      },
      "char_interval": {
        "start_pos": 37,
        "end_pos": 49
      },
      "alignment_status": "match_exact"
    },
    {
      "extraction_class": "has_fault",
      "extraction_text": "服务器X",
      "extraction_index": 4,
      "group_index": 3,
      "description": null,
      "attributes": {
        "from": "服务器X",
        "to": "CPU温度超过90度，服务器自动关机"
      },
      "char_interval": {
        "start_pos": 5,
        "end_pos": 9
      },
      "alignment_status": "match_fuzzy"
    },
    {
      "extraction_class": "solved_by",
      "extraction_text": "CPU温度超过90度，服务器自动关机",
      "extraction_index": 5,
      "group_index": 4,
      "description": null,
      "attributes": {
        "from": "CPU温度超过90度，服务器自动关机",
        "to": "清理风扇灰尘并更换散热硅脂"
      },
      "char_interval": {
        "start_pos": 15,
        "end_pos": 31
      },
      "alignment_status": "match_fuzzy"
    }
  ]
}
```

### 模型配置

```python
from langextract.factory import ModelConfig

config = ModelConfig(
    model_id="deepseek-chat",
    provider="openai",
    provider_kwargs={
        "api_key": "sk-xxxx",
        "base_url": "https://api.deepseek.com",
    },
)
```

### 关键调用参数

| 参数 | 值 | 说明 |
|------|----|------|
| `temperature` | `0.0` | 确定性输出 |
| `use_schema_constraints` | `false` | DeepSeek 不支持 OpenAI strict schema |
| `max_char_buffer` | `2000` | 单次分块最大字符数 |
| `show_progress` | `true` | 显示进度 |

---

## 【规范3】Neo4j 入库节点

### 输入格式

| 字段 | 类型 | 说明 |
|------|------|------|
| `extractions_json` | `object` | LangExtract 输出的 `AnnotatedDocument` JSON 对象 |

### 输出格式

```typescript
interface NeoSaveResult {
  success: boolean;
  nodes_created: {
    device: number;
    fault: number;
    solution: number;
    total: number;
  };
  relations_created: {
    has_fault: number;
    solved_by: number;
    total: number;
  };
}
```

### 图 Schema（Neo4j Label / Property）

```
节点：
  (:Device {name: string})
  (:Fault {description: string, cause: string})
  (:Solution {action: string, result: string})

关系：
  (:Device)-[:HAS_FAULT]->(:Fault)
  (:Fault)-[:SOLVED_BY]->(:Solution)
```

### Cypher 语句模板

#### 创建 Device 节点

```cypher
MERGE (d:Device {name: $name})
```

参数：`{"name": "服务器X"}`

#### 创建 Fault 节点

```cypher
MERGE (f:Fault {description: $description})
SET f.cause = $cause
```

参数：`{"description": "CPU温度超过90度，服务器自动关机", "cause": "散热不良"}`

#### 创建 Solution 节点

```cypher
MERGE (s:Solution {action: $action})
SET s.result = $result
```

参数：`{"action": "清理风扇灰尘并更换散热硅脂", "result": "温度下降"}`

#### 创建 HAS_FAULT 关系（带 substring 容错匹配）

```cypher
MATCH (d:Device {name: $device_name})
MATCH (f:Fault)
WHERE f.description CONTAINS $fault_text OR $fault_text CONTAINS f.description
MERGE (d)-[:HAS_FAULT]->(f)
```

参数：`{"device_name": "服务器X", "fault_text": "CPU温度超过90度，服务器自动关机"}`

#### 创建 SOLVED_BY 关系（带 substring 容错匹配）

```cypher
MATCH (f:Fault)
WHERE f.description CONTAINS $fault_text OR $fault_text CONTAINS f.description
MATCH (s:Solution)
WHERE s.action CONTAINS $solution_text OR $solution_text CONTAINS s.action
MERGE (f)-[:SOLVED_BY]->(s)
```

参数：`{"fault_text": "CPU温度超过90度...", "solution_text": "清理风扇灰尘..."}`

### 入库流程（伪代码）

```python
def save_to_neo4j(extractions: list[Extraction], session) -> Neo4jSaveResult:
    # 第一遍：分类收集实体和关系
    devices = {}      # name -> attrs
    faults = {}       # text -> attrs
    solutions = {}    # text -> attrs
    has_fault_rels = []   # [(device_name, fault_text)]
    solved_by_rels = []   # [(fault_text, solution_text)]

    for ext in extractions:
        if ext.extraction_class == "Device":
            devices[ext.attributes["name"]] = ext.attributes
        elif ext.extraction_class == "Fault":
            faults[ext.extraction_text] = ext.attributes
        elif ext.extraction_class == "Solution":
            solutions[ext.extraction_text] = ext.attributes
        elif ext.extraction_class == "has_fault":
            has_fault_rels.append((ext.attributes["from"], ext.attributes["to"]))
        elif ext.extraction_class == "solved_by":
            solved_by_rels.append((ext.attributes["from"], ext.attributes["to"]))

    # 第二遍：创建实体节点（MERGE 去重）
    for name in devices:
        session.run("MERGE (d:Device {name: $name})", name=name)

    for text, attrs in faults.items():
        session.run("MERGE (f:Fault {description: $desc}) SET f.cause = $cause",
                    desc=text, cause=attrs.get("cause", ""))

    for text, attrs in solutions.items():
        session.run("MERGE (s:Solution {action: $action}) SET s.result = $result",
                    action=text, result=attrs.get("result", ""))

    # 第三遍：创建关系
    for device_name, fault_text in has_fault_rels:
        session.run("MATCH (d:Device {name: $d}) MATCH (f:Fault) "
                    "WHERE f.description CONTAINS $ft OR $ft CONTAINS f.description "
                    "MERGE (d)-[:HAS_FAULT]->(f)",
                    d=device_name, ft=fault_text)

    # ... solved_by 同理

    return {
        "success": True,
        "nodes_created": {"device": n_dev, "fault": n_fault, "solution": n_sol, "total": n_total},
        "relations_created": {"has_fault": n_hf, "solved_by": n_sb, "total": n_rel},
    }
```

### 实际写入验证（来自测试）

| 指标 | 值 |
|------|----|
| Device 节点 | 1 |
| Fault 节点 | 1 |
| Solution 节点 | 1 |
| HAS_FAULT 关系 | 1 |
| SOLVED_BY 关系 | 1 |

**Neo4j 图结构快照：**

```
[Device] {name: "服务器X"}
   -[:HAS_FAULT]->
[Fault] {description: "CPU温度超过90度，服务器自动关机", cause: "散热不良"}
   -[:SOLVED_BY]->
[Solution] {action: "清理风扇灰尘并更换散热硅脂", result: "温度下降"}
```

---

## 【规范4】Agent 查询节点

### 输入格式

| 字段 | 类型 | 说明 |
|------|------|------|
| `question` | `string` | 用户的自然语言问题 |

### Agent 工具列表

#### 工具：query_device

| 属性 | 值 |
|------|----|
| **名称** | `query_device` |
| **描述** | 查询设备的知识信息：输入设备名称，从图数据库查询该设备的故障现象和解决方案。当用户询问某个具体设备的故障或解决方案时，必须调用此工具查询。 |
| **输入** | `device_name: string` — 设备名称 |
| **输出** | `string` — 格式化后的设备故障和解决方案信息 |
| **数据源** | Neo4j 图数据库 |

**Cypher 查询：**

```cypher
MATCH (d:Device {name: $name})-[:HAS_FAULT]->(f:Fault)-[:SOLVED_BY]->(s:Solution)
RETURN d.name AS device, f.description AS fault, s.action AS solution,
       f.cause AS cause, s.result AS result
```

**输出模板：**
```
设备【{device}】故障：{fault}。解决方案：{solution}。原因：{cause}。结果：{result}。
```

### Agent 配置

| 组件 | 值 |
|------|----|
| LLM 模型 | `deepseek-chat`（通过 OpenAI 兼容 API） |
| API 端点 | `https://api.deepseek.com` |
| 温度 | `0.0` |
| Agent 框架 | LangGraph `create_react_agent` |

### System Prompt

```
你是一个设备故障诊断助手。当用户问到某个具体设备的信息时，
必须使用 query_device 工具查询图数据库。
严格根据工具返回的信息回答，不要自行编造。
```

### 输出格式

| 字段 | 类型 | 说明 |
|------|------|------|
| `answer` | `string` | Agent 的自然语言回答 |

### 输出示例

**输入问题：**
```
服务器X有什么故障？
```

**Agent 执行过程：**
```
1. Agent 调用 query_device("服务器X")
2. 工具返回：设备【服务器X】故障：CPU温度超过90度，服务器自动关机。
             解决方案：清理风扇灰尘并更换散热硅脂。原因：散热不良。结果：温度下降。
3. Agent 格式化回答
```

**Agent 最终回答：**
```
根据查询结果，服务器X的故障信息如下：

故障现象：CPU温度超过90度，导致服务器自动关机。
原因：散热不良。
解决方案：清理风扇灰尘并更换散热硅脂。
处理结果：温度下降，恢复正常。

如果您需要进一步了解或操作指导，请随时告诉我！
```

---

## 【规范5】完整流水线

### 整体流程图

```
┌──────────────────────────────────────────────────────────┐
│  Graph RAG 完整流水线                                      │
│                                                            │
│  [原始文档]                                                │
│  PDF / DOCX / TXT                                         │
│     │                                                      │
│     ▼                                                      │
│  ┌──────────────────────────────────────────────────────┐ │
│  │ 节点1: MinerU 解析                                    │ │
│  │  输入: file_path (string)                             │ │
│  │  输出: markdown_text (string)                         │ │
│  │  格式转换: PDF → Markdown                             │ │
│  └───────────────────────┬──────────────────────────────┘ │
│                          │                                  │
│                          ▼                                  │
│  ┌──────────────────────────────────────────────────────┐ │
│  │ 节点2: LangExtract 抽取                               │ │
│  │  输入: markdown_text (string)                         │ │
│  │  输出: annotated_document (JSON)                      │ │
│  │  格式转换: Markdown → {entities[], relations[]}       │ │
│  └───────────────────────┬──────────────────────────────┘ │
│                          │                                  │
│                          ▼                                  │
│  ┌──────────────────────────────────────────────────────┐ │
│  │ 节点3: Neo4j 入库                                     │ │
│  │  输入: extractions[] (JSON array)                     │ │
│  │  输出: {success, nodes_created, relations_created}     │ │
│  │  操作: MERGE 节点 → MERGE 关系                        │ │
│  └───────────────────────┬──────────────────────────────┘ │
│                          │                                  │
│                          ▼                                  │
│  ┌──────────────────────────────────────────────────────┐ │
│  │ 节点4: Agent 问答                                     │ │
│  │  输入: user_question (string)                         │ │
│  │  工具: query_device(device_name) → Cypher → 结果      │ │
│  │  输出: answer (string)                                │ │
│  └──────────────────────────────────────────────────────┘ │
│                                                            │
└──────────────────────────────────────────────────────────┘
```

### 各节点之间的数据流转格式

#### 节点1 → 节点2：MinerU → LangExtract

```
[节点1 输出] markdown_text: string
                    │
                    ▼
[节点2 输入] text_or_documents: string
```

**数据示例：**
```
节点1 输出（string）:
  "设备名称：服务器X\n故障现象：CPU温度超过90度，服务器自动关机\n解决方案：清理风扇灰尘并更换散热硅脂"

节点2 输入: 直接传入该字符串
```

#### 节点2 → 节点3：LangExtract → Neo4j

```
[节点2 输出] AnnotatedDocument {
               extractions: Extraction[]   ← 通过 .extractions 属性访问
             }
                    │
                    ▼
[节点3 输入] extractions: list[Extraction]
```

**数据示例：**
```python
# 节点2 输出的 Python 对象
result.extractions = [
    Extraction(extraction_class="Device", extraction_text="服务器X", attributes={"name": "服务器X"}),
    Extraction(extraction_class="Fault", extraction_text="CPU温度超过90度...", attributes={...}),
    Extraction(extraction_class="Solution", extraction_text="清理风扇灰尘...", attributes={...}),
    Extraction(extraction_class="has_fault", attributes={"from": "...", "to": "..."}),
    Extraction(extraction_class="solved_by", attributes={"from": "...", "to": "..."}),
]

# 节点3 函数签名
def save_to_neo4j(extractions: list[Extraction], session) -> dict:
    ...
```

#### 节点3 → 节点4：Neo4j → Agent

```
[节点3 输出] Neo4j 图数据库（持久化存储）
             Device -[:HAS_FAULT]-> Fault -[:SOLVED_BY]-> Solution
                    │
                    ▼
[节点4 工具] query_device(device_name: str) → Cypher → Neo4j → 格式化字符串
```

**数据示例：**
```cypher
-- 节点4 工具内部执行的查询
MATCH (d:Device {name: "服务器X"})-[:HAS_FAULT]->(f:Fault)-[:SOLVED_BY]->(s:Solution)
RETURN d.name, f.description, s.action, f.cause, s.result

-- 返回结果（由工具格式化为字符串）
"设备【服务器X】故障：CPU温度超过90度，服务器自动关机。
 解决方案：清理风扇灰尘并更换散热硅脂。原因：散热不良。结果：温度下降。"
```

### 完整数据流总结

```
[原始文件]
  .pdf / .docx / .txt
       │
       │ MinerU parse
       ▼
[string] markdown_text
       │
       │ lx.extract()
       ▼
[AnnotatedDocument] {document_id, text, extractions[]}
       │  extraction_class ∈ {Device, Fault, Solution, has_fault, solved_by}
       │
       │ save_to_neo4j()
       ▼
[Neo4j 图]
  (:Device {name}) -[:HAS_FAULT]-> (:Fault {description, cause})
  (:Fault) -[:SOLVED_BY]-> (:Solution {action, result})
       │
       │ query_device(device_name)
       │  └─ MATCH path RETURN ...
       ▼
[string] answer
```

### 测试验证结果（16/16 通过）

| 步骤 | 验证项 | 结果 |
|------|--------|------|
| MinerU | 文本非空 | ✅ |
| LangExtract | 有抽取结果，含 Device/Fault/Solution/has_fault/solved_by | ✅ |
| Neo4j 写入 | 3 个实体节点，2 个关系，节点总数=3，关系总数=2 | ✅ |
| Agent 查询 | query_device 返回正确结果，Agent 回答含故障+方案 | ✅ |
| 端到端 | 从原始文本到 Agent 回答，全链路打通 | ✅ |

---

## 【规范6】API 接口规范

> 框架：FastAPI | 端口：8000 | 基础路径：`/api/v1`
> 所有接口返回 JSON，统一错误格式见 6.6 节。

### 6.1 接口总览

| 方法 | 路径 | 对应节点 | 说明 |
|------|------|----------|------|
| `POST` | `/api/v1/parse` | 规范1 MinerU | 上传文件，返回 Markdown |
| `POST` | `/api/v1/extract` | 规范2 LangExtract | 传入文本，返回实体/关系 JSON |
| `POST` | `/api/v1/ingest` | 规范3 Neo4j | 传入抽取 JSON，写入图数据库 |
| `POST` | `/api/v1/query` | 规范4 Agent | 传入问题，返回 Agent 回答 |
| `POST` | `/api/v1/pipeline` | 规范5 流水线 | 上传文件，全流程执行，返回回答 |
| `GET` | `/api/v1/health` | — | 健康检查 |

---

### 6.2 POST /api/v1/parse — MinerU 解析

**请求：**

| 参数 | 位置 | 类型 | 必填 | 说明 |
|------|------|------|------|------|
| `file` | form-data | `binary` | 是 | 上传的文件（PDF/DOCX/图片） |
| `backend` | form-data | `string` | 否 | 解析后端，默认 `hybrid-auto-engine` |
| `method` | form-data | `string` | 否 | 解析方法，`auto`/`txt`/`ocr`，默认 `auto` |
| `lang` | form-data | `string` | 否 | OCR 语言，默认 `ch` |
| `make_mode` | form-data | `string` | 否 | 输出模式，`mm_markdown`/`nlp_markdown`，默认 `mm_markdown` |

**响应 `200`：**

```json
{
  "success": true,
  "data": {
    "file_name": "report.pdf",
    "markdown_text": "设备名称：服务器X\n故障现象：CPU温度超过90度...",
    "page_count": 3,
    "parse_time_ms": 1250
  }
}
```

**响应字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `success` | `bool` | 是否成功 |
| `data.file_name` | `string` | 原始文件名 |
| `data.markdown_text` | `string` | MinerU 解析出的 Markdown 文本 |
| `data.page_count` | `int` | 文档总页数 |
| `data.parse_time_ms` | `int` | 解析耗时（毫秒） |

**请求示例（curl）：**

```bash
curl -X POST http://localhost:8000/api/v1/parse \
  -F "file=@report.pdf" \
  -F "method=auto" \
  -F "lang=ch"
```

---

### 6.3 POST /api/v1/extract — LangExtract 抽取

**请求：**

```json
{
  "text": "设备名称：服务器X\n故障现象：CPU温度超过90度，服务器自动关机\n解决方案：清理风扇灰尘并更换散热硅脂",
  "options": {
    "temperature": 0.0,
    "max_char_buffer": 2000
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | `string` | 是 | Markdown 文本（MinerU 输出或任意文本） |
| `options.temperature` | `float` | 否 | 模型温度，默认 0.0 |
| `options.max_char_buffer` | `int` | 否 | 分块大小，默认 2000 |

**响应 `200`：**

```json
{
  "success": true,
  "data": {
    "document_id": "doc_a1b2c3d4",
    "extractions": [
      {
        "extraction_class": "Device",
        "extraction_text": "服务器X",
        "extraction_index": 1,
        "group_index": 0,
        "description": null,
        "attributes": {"name": "服务器X"},
        "char_interval": {"start_pos": 5, "end_pos": 9},
        "alignment_status": "match_exact"
      },
      {
        "extraction_class": "Fault",
        "extraction_text": "CPU温度超过90度，服务器自动关机",
        "extraction_index": 2,
        "group_index": 1,
        "description": null,
        "attributes": {"device": "服务器X", "cause": "散热不良"},
        "char_interval": {"start_pos": 15, "end_pos": 31},
        "alignment_status": "match_exact"
      },
      {
        "extraction_class": "Solution",
        "extraction_text": "清理风扇灰尘并更换散热硅脂",
        "extraction_index": 3,
        "group_index": 2,
        "description": null,
        "attributes": {"action": "清洁和更换散热材料", "result": "温度下降"},
        "char_interval": {"start_pos": 37, "end_pos": 49},
        "alignment_status": "match_exact"
      },
      {
        "extraction_class": "has_fault",
        "extraction_text": "服务器X",
        "extraction_index": 4,
        "group_index": 3,
        "description": null,
        "attributes": {"from": "服务器X", "to": "CPU温度超过90度，服务器自动关机"},
        "char_interval": {"start_pos": 5, "end_pos": 9},
        "alignment_status": "match_fuzzy"
      },
      {
        "extraction_class": "solved_by",
        "extraction_text": "CPU温度超过90度，服务器自动关机",
        "extraction_index": 5,
        "group_index": 4,
        "description": null,
        "attributes": {"from": "CPU温度超过90度，服务器自动关机", "to": "清理风扇灰尘并更换散热硅脂"},
        "char_interval": {"start_pos": 15, "end_pos": 31},
        "alignment_status": "match_fuzzy"
      }
    ],
    "stats": {
      "entity_count": {"Device": 1, "Fault": 1, "Solution": 1},
      "relation_count": {"has_fault": 1, "solved_by": 1},
      "extract_time_ms": 3200
    }
  }
}
```

**响应字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `success` | `bool` | 是否成功 |
| `data.document_id` | `string` | 文档唯一 ID |
| `data.extractions` | `array<Extraction>` | 抽取结果列表（Schema 见规范2） |
| `data.stats.entity_count` | `object` | 各类实体数量 |
| `data.stats.relation_count` | `object` | 各类关系数量 |
| `data.stats.extract_time_ms` | `int` | 抽取耗时（毫秒） |

**请求示例（curl）：**

```bash
curl -X POST http://localhost:8000/api/v1/extract \
  -H "Content-Type: application/json" \
  -d '{"text": "设备名称：服务器X\n故障现象：CPU温度超过90度...\n解决方案：清理风扇灰尘..."}'
```

---

### 6.4 POST /api/v1/ingest — Neo4j 入库

**请求：**

```json
{
  "document_id": "doc_a1b2c3d4",
  "extractions": [
    {
      "extraction_class": "Device",
      "extraction_text": "服务器X",
      "attributes": {"name": "服务器X"}
    },
    {
      "extraction_class": "Fault",
      "extraction_text": "CPU温度超过90度，服务器自动关机",
      "attributes": {"device": "服务器X", "cause": "散热不良"}
    },
    {
      "extraction_class": "Solution",
      "extraction_text": "清理风扇灰尘并更换散热硅脂",
      "attributes": {"action": "清洁和更换散热材料", "result": "温度下降"}
    },
    {
      "extraction_class": "has_fault",
      "attributes": {"from": "服务器X", "to": "CPU温度超过90度，服务器自动关机"}
    },
    {
      "extraction_class": "solved_by",
      "attributes": {"from": "CPU温度超过90度，服务器自动关机", "to": "清理风扇灰尘并更换散热硅脂"}
    }
  ]
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `document_id` | `string` | 否 | 来源文档 ID，用于溯源 |
| `extractions` | `array<Extraction>` | 是 | 抽取结果列表 |

**响应 `200`：**

```json
{
  "success": true,
  "data": {
    "nodes_created": {
      "device": 1,
      "fault": 1,
      "solution": 1,
      "total": 3
    },
    "relations_created": {
      "has_fault": 1,
      "solved_by": 1,
      "total": 2
    },
    "ingest_time_ms": 185
  }
}
```

**响应字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `success` | `bool` | 是否成功 |
| `data.nodes_created.device` | `int` | 新写入的 Device 节点数 |
| `data.nodes_created.fault` | `int` | 新写入的 Fault 节点数 |
| `data.nodes_created.solution` | `int` | 新写入的 Solution 节点数 |
| `data.nodes_created.total` | `int` | 新写入节点总数 |
| `data.relations_created.has_fault` | `int` | 新写入的 HAS_FAULT 关系数 |
| `data.relations_created.solved_by` | `int` | 新写入的 SOLVED_BY 关系数 |
| `data.relations_created.total` | `int` | 新写入关系总数 |
| `data.ingest_time_ms` | `int` | 入库耗时（毫秒） |

**请求示例（curl）：**

```bash
curl -X POST http://localhost:8000/api/v1/ingest \
  -H "Content-Type: application/json" \
  -d '{"extractions": [...]}'
```

---

### 6.5 POST /api/v1/query — Agent 问答

**请求：**

```json
{
  "question": "服务器X有什么故障？",
  "options": {
    "temperature": 0.0
  }
}
```

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `question` | `string` | 是 | 用户自然语言问题 |
| `options.temperature` | `float` | 否 | Agent LLM 温度，默认 0.0 |

**响应 `200`：**

```json
{
  "success": true,
  "data": {
    "question": "服务器X有什么故障？",
    "answer": "根据查询结果，服务器X的故障信息如下：\n\n故障现象：CPU温度超过90度，导致服务器自动关机。\n原因：散热不良。\n解决方案：清理风扇灰尘并更换散热硅脂。\n处理结果：温度下降，恢复正常。\n\n如果您需要进一步了解或操作指导，请随时告诉我！",
    "tool_calls": [
      {
        "tool": "query_device",
        "args": {"device_name": "服务器X"},
        "result": "设备【服务器X】故障：CPU温度超过90度，服务器自动关机。解决方案：清理风扇灰尘并更换散热硅脂。原因：散热不良。结果：温度下降。"
      }
    ],
    "query_time_ms": 4200
  }
}
```

**响应字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `success` | `bool` | 是否成功 |
| `data.question` | `string` | 原始问题（回显） |
| `data.answer` | `string` | Agent 最终回答（自然语言） |
| `data.tool_calls` | `array` | Agent 调用的工具及返回结果 |
| `data.tool_calls[].tool` | `string` | 工具名称 |
| `data.tool_calls[].args` | `object` | 工具调用参数 |
| `data.tool_calls[].result` | `string` | 工具返回结果 |
| `data.query_time_ms` | `int` | 问答耗时（毫秒） |

**请求示例（curl）：**

```bash
curl -X POST http://localhost:8000/api/v1/query \
  -H "Content-Type: application/json" \
  -d '{"question": "服务器X有什么故障？"}'
```

---

### 6.6 POST /api/v1/pipeline — 完整流水线

> 一步执行：上传文件 → MinerU 解析 → LangExtract 抽取 → Neo4j 入库 → Agent 问答。

**请求：**

| 参数 | 位置 | 类型 | 必填 | 说明 |
|------|------|------|------|------|
| `file` | form-data | `binary` | 是 | 上传的文件（PDF/DOCX/图片） |
| `question` | form-data | `string` | 是 | 针对该文档的提问 |
| `method` | form-data | `string` | 否 | 解析方法，默认 `auto` |

**响应 `200`：**

```json
{
  "success": true,
  "data": {
    "file_name": "report.pdf",
    "pipeline_steps": {
      "parse": {
        "status": "ok",
        "time_ms": 1250,
        "output_preview": "设备名称：服务器X\n故障现象：CPU温度超过90度..."
      },
      "extract": {
        "status": "ok",
        "time_ms": 3200,
        "entity_count": {"Device": 1, "Fault": 1, "Solution": 1},
        "relation_count": {"has_fault": 1, "solved_by": 1}
      },
      "ingest": {
        "status": "ok",
        "time_ms": 185,
        "nodes_created": {"device": 1, "fault": 1, "solution": 1, "total": 3},
        "relations_created": {"has_fault": 1, "solved_by": 1, "total": 2}
      },
      "query": {
        "status": "ok",
        "time_ms": 4200,
        "tool_calls": [
          {"tool": "query_device", "args": {"device_name": "服务器X"}}
        ]
      }
    },
    "total_time_ms": 8835,
    "question": "服务器X有什么故障？",
    "answer": "根据查询结果，服务器X的故障信息如下：\n\n故障现象：CPU温度超过90度，导致服务器自动关机。\n原因：散热不良。\n解决方案：清理风扇灰尘并更换散热硅脂。\n处理结果：温度下降，恢复正常。"
  }
}
```

**响应字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `success` | `bool` | 是否成功 |
| `data.file_name` | `string` | 原始文件名 |
| `data.pipeline_steps.parse` | `object` | MinerU 解析阶段结果 |
| `data.pipeline_steps.extract` | `object` | LangExtract 抽取阶段结果 |
| `data.pipeline_steps.ingest` | `object` | Neo4j 入库阶段结果 |
| `data.pipeline_steps.query` | `object` | Agent 问答阶段结果 |
| `data.total_time_ms` | `int` | 全流程总耗时（毫秒） |
| `data.question` | `string` | 用户问题（回显） |
| `data.answer` | `string` | Agent 最终回答 |

**各步骤 `status` 枚举值：**

| 值 | 说明 |
|----|------|
| `ok` | 成功 |
| `skipped` | 跳过（前置步骤失败） |
| `error` | 失败（含错误信息） |

**请求示例（curl）：**

```bash
curl -X POST http://localhost:8000/api/v1/pipeline \
  -F "file=@report.pdf" \
  -F "question=服务器X有什么故障？"
```

---

### 6.7 GET /api/v1/health — 健康检查

**响应 `200`：**

```json
{
  "status": "healthy",
  "checks": {
    "neo4j": "connected",
    "llm": "available",
    "mineru": "available"
  },
  "version": "1.0.0"
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `status` | `string` | `healthy` / `degraded` / `unhealthy` |
| `checks.neo4j` | `string` | Neo4j 连接状态 |
| `checks.llm` | `string` | LLM API 可用状态 |
| `checks.mineru` | `string` | MinerU 可用状态 |
| `version` | `string` | API 版本号 |

---

### 6.8 统一错误响应

所有接口在出错时返回以下格式：

```json
{
  "success": false,
  "error": {
    "code": "NEO4J_CONNECTION_FAILED",
    "message": "无法连接到 Neo4j 数据库：Connection reset",
    "step": "ingest",
    "timestamp": "2026-06-10T14:30:00Z"
  }
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `success` | `bool` | 固定为 `false` |
| `error.code` | `string` | 机器可读的错误码 |
| `error.message` | `string` | 人类可读的错误描述 |
| `error.step` | `string` | 出错的流水线阶段（`parse`/`extract`/`ingest`/`query`） |
| `error.timestamp` | `string` | ISO 8601 时间戳 |

**错误码枚举：**

| 错误码 | HTTP 状态码 | 说明 |
|--------|------------|------|
| `FILE_NOT_SUPPORTED` | 400 | 不支持的文件格式 |
| `FILE_TOO_LARGE` | 413 | 文件超过大小限制（默认 50MB） |
| `PARSE_FAILED` | 500 | MinerU 解析失败 |
| `EXTRACT_FAILED` | 500 | LangExtract 抽取失败 |
| `EXTRACT_EMPTY` | 422 | 抽取结果为空（无实体/关系） |
| `NEO4J_CONNECTION_FAILED` | 503 | Neo4j 数据库连接失败 |
| `INGEST_FAILED` | 500 | Neo4j 写入失败 |
| `LLM_UNAVAILABLE` | 503 | LLM API 不可用 |
| `QUERY_FAILED` | 500 | Agent 问答执行失败 |
| `VALIDATION_ERROR` | 422 | 请求参数校验失败 |

### 6.9 API 交互流程图

```
Client                          FastAPI                          Backend Nodes
  │                                │                                  │
  │  POST /api/v1/pipeline         │                                  │
  │  (file + question)             │                                  │
  │ ──────────────────────────────>│                                  │
  │                                │  save file to temp              │
  │                                │  call MinerU parse              │
  │                                │ ────────────────────────────────>│ mineru_parse.py
  │                                │ <──── markdown_text ─────────────│
  │                                │                                  │
  │                                │  call LangExtract               │
  │                                │ ────────────────────────────────>│ langextract_extract.py
  │                                │ <──── extractions JSON ──────────│
  │                                │                                  │
  │                                │  call Neo4j ingest              │
  │                                │ ────────────────────────────────>│ neo4j_ingest.py
  │                                │ <──── save result ───────────────│
  │                                │                                  │
  │                                │  call Agent query               │
  │                                │ ────────────────────────────────>│ agent_query.py
  │                                │ <──── answer string ─────────────│
  │                                │                                  │
  │ <── {success, answer, ...} ─── │                                  │
  │                                │                                  │
```

**或分步调用（逐个节点）：**

```
Client                          FastAPI                          Backend Nodes
  │                                │                                  │
  │  POST /api/v1/parse            │                                  │
  │  (file)                        │                                  │
  │ ──────────────────────────────>│ ────> mineru_parse.py            │
  │ <── {markdown_text} ───────────│                                  │
  │                                │                                  │
  │  POST /api/v1/extract          │                                  │
  │  ({text: markdown_text})       │                                  │
  │ ──────────────────────────────>│ ────> langextract_extract.py     │
  │ <── {extractions[]} ───────────│                                  │
  │                                │                                  │
  │  POST /api/v1/ingest           │                                  │
  │  ({extractions: [...]})        │                                  │
  │ ──────────────────────────────>│ ────> neo4j_ingest.py            │
  │ <── {nodes_created, ...} ──────│                                  │
  │                                │                                  │
  │  POST /api/v1/query            │                                  │
  │  ({question: "..."})           │                                  │
  │ ──────────────────────────────>│ ────> agent_query.py             │
  │ <── {answer: "..."} ───────────│                                  │
```

---

## 附录：关键配置速查

### Neo4j 连接

```python
from neo4j import GraphDatabase

URI = "neo4j+ssc://<instance-id>.databases.neo4j.io"
AUTH = ("neo4j", "<password>")
driver = GraphDatabase.driver(URI, auth=AUTH)
```

### Python 依赖

```
neo4j==6.2.0
langchain-openai
langgraph
langextract==1.5.0
```

### LangExtract 少样本示例（IT 运维本体）

定义 3 个实体和 2 个关系：
- **实体**：Device, Fault, Solution
- **关系**：`Device -[:HAS_FAULT]-> Fault -[:SOLVED_BY]-> Solution`
