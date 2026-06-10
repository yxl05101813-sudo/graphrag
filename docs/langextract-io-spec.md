# LangExtract 输入输出规范

> 版本: 1.5.0 | 许可: Apache 2.0 | 仓库: github.com/google/langextract

## 概述

LangExtract 是 Google 开发的一个 Python 库，利用 LLM（大语言模型）从非结构化文本文档中提取结构化信息。它通过少样本示例（few-shot examples）定义提取任务，无需微调即可适用于任意领域。每次提取结果都会映射回源文本的精确字符位置（source grounding）。

---

## 1. 输入规范

### 1.1 主入口函数

```python
import langextract as lx

result = lx.extract(
    text_or_documents=...,    # 必填：文本输入
    examples=...,             # 必填：少样本示例
    prompt_description=...,   # 可选：提取任务描述
    model_id="gemini-3.5-flash",  # 模型选择
    ...
)
```

### 1.2 接受的输入类型

#### A. 原始字符串（最常用）

```python
result = lx.extract(
    text_or_documents="患者于2024年1月15日入院，主诉胸痛3天...",
    examples=[...]
)
# 返回: AnnotatedDocument
```

#### B. `Document` 对象列表

```python
from langextract import data

docs = [
    data.Document(text="文档内容...", additional_context="补充上下文"),
    data.Document(text="另一份文档..."),
]
result = lx.extract(text_or_documents=docs, examples=[...])
# 返回: list[AnnotatedDocument]
```

**`Document` 数据类定义**（`core/data.py:129`）：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `text` | `str` | 是 | 待提取的原始文本 |
| `additional_context` | `str \| None` | 否 | 注入到 prompt 中的补充上下文，帮助模型理解文档背景 |
| `_document_id` | `str \| None` | 否 | 文档唯一标识，未指定时自动生成 UUID |

#### C. URL 字符串（需开启 `fetch_urls=True`）

```python
result = lx.extract(
    text_or_documents="https://example.com/report.txt",
    fetch_urls=True,
    examples=[...]
)
```

支持 `http://` 和 `https://` 协议，内部通过 `requests.get()` 下载文本。

#### D. CSV 文件

```python
from langextract.io import Dataset

dataset = Dataset(
    input_path="documents.csv",
    id_key="doc_id",      # 文档ID对应的列名
    text_key="content"    # 文本内容对应的列名
)
for doc in dataset.load():
    result = lx.extract(text_or_documents=[doc], examples=[...])
```

#### E. 少样本示例（`ExampleData`，必填）

```python
from langextract.data import ExampleData, Extraction

examples = [
    ExampleData(
        text="Romeo, 16岁，蒙太古家族。他对Juliet一见钟情。",
        extractions=[
            Extraction(
                extraction_class="character",
                extraction_text="Romeo",
                attributes={"age": "16", "family": "蒙太古"}
            ),
            Extraction(
                extraction_class="emotion",
                extraction_text="一见钟情",
                attributes={"target": "Juliet"}
            ),
        ]
    ),
    # ... 更多示例
]
```

**`ExampleData` 字段**：

| 字段 | 类型 | 说明 |
|---|---|---|
| `text` | `str` | 示例源文本 |
| `extractions` | `list[Extraction]` | 从该文本中提取的结构化数据 |

**`Extraction` 字段**：

| 字段 | 类型 | 说明 |
|---|---|---|
| `extraction_class` | `str` | 提取类别，如 `"character"`、`"symptom"`、`"medication"` |
| `extraction_text` | `str` | 源文本中的原文字符串（逐字引用） |
| `char_interval` | `CharInterval \| None` | 在源文本中的字符区间 `(start_pos, end_pos)` |
| `attributes` | `dict[str, str \| list[str]] \| None` | 附加属性键值对，如 `{"age": "16"}` |
| `description` | `str \| None` | 该提取项的补充描述 |
| `group_index` | `int \| None` | 分组索引，用于关联同一实体的多次提取 |

---

## 2. 输出规范

### 2.1 主输出类型

- **输入为单字符串** → 返回 `AnnotatedDocument`
- **输入为 `Document` 列表** → 返回 `list[AnnotatedDocument]`

### 2.2 `AnnotatedDocument` 结构

```python
@dataclasses.dataclass
class AnnotatedDocument:
    document_id: str                    # 文档唯一ID（UUID）
    text: str | None                    # 原始文本
    extractions: list[Extraction] | None  # 提取结果列表
```

### 2.3 输出中的 `Extraction` 完整字段

每个提取结果包含以下字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `extraction_class` | `str` | 提取类别 |
| `extraction_text` | `str` | 源文中的原文字符串 |
| `extraction_index` | `int \| None` | 提取序号 |
| `group_index` | `int \| None` | 分组索引 |
| `char_interval` | `CharInterval \| None` | 字符区间 `{"start_pos": int, "end_pos": int}` |
| `alignment_status` | `AlignmentStatus \| None` | 对齐状态（见下表） |
| `description` | `str \| None` | 补充描述 |
| `attributes` | `dict[str, str \| list[str]] \| None` | 附加属性 |

**对齐状态枚举值**：

| 值 | 含义 |
|---|---|
| `"match_exact"` | 在源文本中精确匹配 |
| `"match_greater"` | 匹配到更长文本（模型输出包含额外上下文） |
| `"match_lesser"` | 匹配到更短文本（模型输出被截断） |
| `"match_fuzzy"` | 模糊匹配（LCS 算法，阈值 0.75） |
| `null` | 未能在源文本中定位 |

### 2.4 JSONL 序列化格式

使用 `lx.io.save_annotated_documents(results, "output.jsonl")` 保存为 JSONL 格式，每行一个 `AnnotatedDocument`：

```json
{
    "document_id": "a1b2c3d4-...",
    "text": "Romeo, 16岁，蒙太古家族。他对Juliet一见钟情。",
    "extractions": [
        {
            "extraction_class": "character",
            "extraction_text": "Romeo",
            "extraction_index": 1,
            "group_index": 0,
            "description": null,
            "attributes": {
                "age": "16",
                "family": "蒙太古"
            },
            "char_interval": {
                "start_pos": 0,
                "end_pos": 5
            },
            "alignment_status": "match_exact"
        },
        {
            "extraction_class": "emotion",
            "extraction_text": "一见钟情",
            "extraction_index": 2,
            "group_index": 0,
            "description": null,
            "attributes": {
                "target": "Juliet"
            },
            "char_interval": {
                "start_pos": 18,
                "end_pos": 22
            },
            "alignment_status": "match_exact"
        }
    ]
}
```

JSONL 中的字段规则：
- `AlignmentStatus` 枚举值转为小写蛇形字符串
- NumPy 整数转为 Python `int`
- 下划线前缀的内部字段（如 `_document_id`）不输出

---

## 3. 完整 Pipeline 流程

```
输入文本
  │
  ├─[1] Prompt 校验 ─── 验证少样本示例中的 extraction_text 在示例文本中能被找到
  │
  ├─[2] URL 下载 ─── 如果 fetch_urls=True，从网络获取文本
  │
  ├─[3] 文本分块 ─── ChunkIterator 按 max_char_buffer 大小分块，尊重句子边界
  │
  ├─[4] Prompt 构建 ─── ContextAwarePromptBuilder 生成 Q&A 格式的 prompt，
  │                     注入描述、上下文、少样本示例和当前分块
  │
  ├─[5] LLM 推理 ─── 调用 Gemini / OpenAI / Ollama，多线程并行处理
  │
  ├─[6] 结果解析 ─── Resolver 将模型输出解析为 Extraction 对象列表
  │
  ├─[7] 文本对齐 ─── WordAligner 将 extraction_text 映射回源文本的精确字符位置
  │                  先精确匹配（difflib），再模糊匹配（LCS，阈值 0.75）
  │
  ├─[8] 多轮合并 ─── 若 extraction_passes > 1，合并多轮结果（首轮优先，补充不重叠部分）
  │
  └─[9] 输出 ─── 返回 AnnotatedDocument（含 extraction 列表 + 原始文本）
```

---

## 4. 支持的 LLM 提供商

| 提供商 | model_id 示例 | 结构化输出方式 |
|---|---|---|
| **Gemini** | `gemini-3.5-flash`、`gemini-3.5-pro` | `response_schema`（OpenAPI 3.0） |
| **OpenAI** | `gpt-4o`、`gpt-4-turbo` | Structured Outputs（JSON Schema strict mode） |
| **Ollama** | `llama3`、`mistral` | JSON mode（`format: json`） |

API Key 通过环境变量自动读取：
- Gemini: `GEMINI_API_KEY`
- OpenAI: `OPENAI_API_KEY`

---

## 5. 关键参数速查

| 参数 | 类型 | 默认值 | 说明 |
|---|---|---|---|
| `text_or_documents` | `str \| Iterable[Document]` | — | 输入文本（必填） |
| `examples` | `Sequence[ExampleData]` | — | 少样本示例（必填） |
| `prompt_description` | `str \| None` | `None` | 提取任务的自然语言描述 |
| `model_id` | `str` | `"gemini-3.5-flash"` | 模型标识符 |
| `max_char_buffer` | `int` | `1000` | 每个分块的最大字符数 |
| `batch_length` | `int` | `10` | 每批处理的分块数 |
| `max_workers` | `int` | `10` | 并行线程数 |
| `extraction_passes` | `int` | `1` | 多轮提取合并次数（提高召回率） |
| `temperature` | `float \| None` | `None` | 模型温度 |
| `fetch_urls` | `bool` | `False` | 是否将输入视为 URL 并下载 |
| `show_progress` | `bool` | `True` | 显示 tqdm 进度条 |
| `use_schema_constraints` | `bool` | `True` | 是否启用结构化输出约束 |
| `prompt_validation_level` | `PromptValidationLevel` | `WARNING` | Prompt 校验严格程度 |
| `additional_context` | `str \| None` | `None` | 注入所有 prompt 的全局上下文 |

---

## 6. 典型使用示例

```python
import langextract as lx
from langextract.data import ExampleData, Extraction

# 1. 定义少样本示例
examples = [
    ExampleData(
        text="CT显示右肺上叶有2.3cm结节，边缘毛糙。",
        extractions=[
            Extraction(
                extraction_class="finding",
                extraction_text="右肺上叶有2.3cm结节",
                attributes={
                    "modality": "CT",
                    "size_cm": "2.3",
                    "location": "右肺上叶"
                }
            ),
            Extraction(
                extraction_class="characteristic",
                extraction_text="边缘毛糙",
                attributes={"feature": "边缘毛糙"}
            ),
        ]
    ),
    # ... 再加 3-5 个示例
]

# 2. 执行提取
result = lx.extract(
    text_or_documents="MRI显示左肺下叶1.8cm肿块，边缘光滑。纵隔淋巴结肿大。",
    prompt_description="从放射报告文本中提取影像发现及其特征。",
    examples=examples,
    model_id="gemini-3.5-flash",
    max_char_buffer=1500,
    extraction_passes=2,
)

# 3. 查看结果
for ext in result.extractions:
    print(f"[{ext.extraction_class}] {ext.extraction_text}")
    if ext.attributes:
        for k, v in ext.attributes.items():
            print(f"    {k}: {v}")
    print(f"    位置: {ext.char_interval}")
    print()

# 4. 保存为 JSONL
lx.io.save_annotated_documents([result], "output.jsonl")

# 5. 可视化（Jupyter / Colab）
lx.visualize("output.jsonl")
```

---

## 7. 异常体系

| 异常类 | 触发条件 |
|---|---|
| `ExtractionError` | 通用提取错误（基类） |
| `PromptAlignmentError` | 示例文本中找不到 extraction_text |
| `PromptValidationError` | Prompt 校验相关的其他错误 |
