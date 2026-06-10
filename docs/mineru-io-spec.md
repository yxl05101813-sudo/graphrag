# MinerU 输入/输出规范

> 基于 MinerU 源码分析（`C:\Users\Lenovo\Desktop\💻 项目\MinerU-master`），版本：MinerU 2.5+
> 源码核心路径：`mineru/cli/common.py`、`mineru/utils/enum_class.py`、`mineru/backend/`

---

## 1. 支持的输入格式

### 1.1 文件类型总览

| 类别 | 扩展名 | 处理方式 |
|------|--------|----------|
| **PDF** | `.pdf` | 直接送入 PDF 解析管线 |
| **图片** | `.png` `.jpeg` `.jpg` `.jp2` `.webp` `.gif` `.bmp` `.tiff` | 内存中通过 Pillow 转为单页 PDF，再送入 PDF 解析管线 |
| **Word** | `.docx` | 独立 Office 解析后端 |
| **PowerPoint** | `.pptx` | 独立 Office 解析后端 |
| **Excel** | `.xlsx` | 独立 Office 解析后端 |

### 1.2 格式识别机制

MinerU 使用 **Google Magika**（内容级文件类型检测，非仅扩展名）来识别文件格式，同时做了两重兜底：

1. **PDF 签名检测**：读取文件头字节检测 `%PDF` 签名，防止 Magika 将 PDF 误判为 `ai` 或 `html`
2. **OOXML 内部检测**：对 `.docx` / `.pptx` / `.xlsx` 这类 ZIP 容器格式，解包读取 `_rels/.rels` 和 `[Content_Types].xml`，通过关系类型和 Content-Type 精确区分 Office 子类型

### 1.3 输入来源

| 来源 | 方式 |
|------|------|
| **本地文件** | `mineru -p /path/to/file.pdf` |
| **本地目录** | `mineru -p /path/to/dir/`（递归扫描，自动过滤不支持格式） |
| **HTTP API** | `POST /file_parse` 或 `POST /tasks`，multipart/form-data 上传 |
| **Gradio Web UI** | `mineru-gradio`，拖拽上传 |

---

## 2. CLI 使用方式

### 2.1 基本命令

```bash
mineru -p <输入路径> -o <输出目录> [选项]
```

### 2.2 核心参数

| 参数 | 简写 | 类型 | 默认值 | 说明 |
|------|------|------|--------|------|
| `--path` | `-p` | Path | **必填** | 输入文件或目录路径 |
| `--output` | `-o` | Path | **必填** | 输出目录路径 |
| `--backend` | `-b` | Choice | `hybrid-auto-engine` | 解析后端 |
| `--method` | `-m` | Choice | `auto` | PDF 解析方法（`auto` / `txt` / `ocr`） |
| `--lang` | `-l` | Choice | `ch` | OCR 语言 |
| `--start` | `-s` | int | `0` | 起始页（0-indexed） |
| `--end` | `-e` | int | `None` | 结束页（0-indexed） |
| `--formula` | `-f` | bool | `True` | 启用公式解析 |
| `--table` | `-t` | bool | `True` | 启用表格解析 |
| `--image-analysis` | | bool | `True` | 启用图片/图表分析（VLM/Hybrid后端） |
| `--url` | `-u` | str | `None` | VLM/Hybrid HTTP 客户端服务端地址 |
| `--api-url` | | str | `None` | 远程 MinerU API 地址（跳过本地服务） |

### 2.3 后端选项

| 后端 | 说明 |
|------|------|
| `pipeline` | 纯本地 Pipeline 后端（依赖 torch） |
| `vlm-http-client` | VLM 远程客户端（无需 torch） |
| `hybrid-http-client` | 混合远程客户端（无需 torch） |
| `vlm-auto-engine` | VLM 自动引擎（本地推理） |
| `hybrid-auto-engine` | **默认**，混合自动引擎（VLM + Pipeline 本地） |

### 2.4 使用示例

```bash
# 解析单个 PDF
mineru -p document.pdf -o output/

# 解析整个目录
mineru -p ./input_dir/ -o ./output/

# 使用纯 pipeline 后端 + OCR 模式 + 英文
mineru -p document.pdf -o output/ -b pipeline -m ocr -l en

# 解析指定页码范围
mineru -p document.pdf -o output/ -s 0 -e 10

# 连接远程 API 服务
mineru -p document.pdf -o output/ --api-url http://192.168.1.100:8000

# 只生成文本 Markdown（不含图片/表格/图表）
# （通过 MakeMode 控制 -- 见下文输出格式）
```

---

## 3. 输出规范

### 3.1 MakeMode —— 输出模式

每个文件的输出模式由 `MakeMode` 枚举控制（`mineru/utils/enum_class.py:89-93`）：

| MakeMode | 值 | 说明 |
|----------|----|------|
| `MM_MD` | `mm_markdown` | **多模态 Markdown（默认）**——包含图片引用、HTML表格、LaTeX公式 |
| `NLP_MD` | `nlp_markdown` | **纯文本 Markdown**——仅保留文本内容，去掉图片/表格/图表 |
| `CONTENT_LIST` | `content_list` | **结构化 JSON**——按块组织的结构化内容列表（v1） |
| `CONTENT_LIST_V2` | `content_list_v2` | **结构化 JSON v2**——更细粒度的 span 级结构化内容列表 |

### 3.2 输出目录结构

对于一个输入文件 `example.pdf`，输出如下：

```
output/example/
├── example.md                      # Markdown 主文件（MM_MD 或 NLP_MD）
├── example_middle.json             # 中间结构化表示（pdf_info、段落块、页面坐标）
├── example_model.json              # 模型原始推理输出
├── example_content_list.json       # 结构化内容列表 v1
├── example_content_list_v2.json    # 结构化内容列表 v2（更细粒度）
├── example_origin.pdf              # 原始输入文件副本
├── example_layout.pdf              # 布局可视化（可选，bbox 标注）
├── example_span.pdf                # Span 可视化（可选，span 级 bbox 标注）
└── images/                         # 提取的图片
    ├── image_001.png
    ├── image_002.jpeg
    └── ...
```

### 3.3 Markdown 输出格式（`{stem}.md`）

#### 文本块 → Markdown

| 文档元素 | Markdown 渲染 |
|----------|--------------|
| 正文段落 | 纯文本段落，行内公式以 `$...$` 包裹 |
| 标题 | `#` ~ `######`（级数自动检测） |
| 列表 | Markdown 无序/有序列表（`- ` / `1. `） |
| 代码块 | ` ```language\n...\n``` ` |
| 公式块 | `$$...$$` 或图片回退（`![](path)`） |
| 引用文本 | 有序列表（`1. ...`） |

#### 视觉块 → Markdown

| 文档元素 | Markdown 渲染 |
|----------|--------------|
| 图片 | `![caption](images/xxx.png)` + 脚注文本 |
| 表格 | HTML `<table>` 标签（保留合并单元格、样式），同时附带 `![](images/xxx.png)` 截图 |
| 图表 | `![caption](images/xxx.png)` + 脚注文本 |
| 代码（渲染图） | ` ```language\n...\n``` ` |

#### NLP_MD 与 MM_MD 的区别

- **MM_MD**：保留所有视觉元素（图片、表格 HTML、图表）
- **NLP_MD**：跳过所有 `image` / `table` / `chart` 类型的块，仅输出纯文本内容。适合纯文本 NLP 下游任务

### 3.4 Content List JSON（`{stem}_content_list.json`）

顶层为 JSON 数组，每个元素为一个内容块：

```json
[
  {
    "type": "text",
    "text": "段落文本内容...",
    "bbox": [x0, y0, x1, y1],
    "page_idx": 0
  },
  {
    "type": "text",
    "text": "# 一级标题内容",
    "text_level": 1,
    "bbox": [x0, y0, x1, y1],
    "page_idx": 0
  },
  {
    "type": "image",
    "img_path": "images/image_001.png",
    "image_caption": ["图注文本"],
    "image_footnote": ["脚注文本"],
    "bbox": [x0, y0, x1, y1],
    "page_idx": 0
  },
  {
    "type": "table",
    "img_path": "images/table_001.png",
    "table_body": "<table>...</table>",
    "table_caption": ["表注文本"],
    "table_footnote": ["表注脚注"],
    "bbox": [x0, y0, x1, y1],
    "page_idx": 1
  },
  {
    "type": "chart",
    "img_path": "images/chart_001.png",
    "content": "...",
    "chart_caption": ["图表标题"],
    "chart_footnote": [],
    "bbox": [x0, y0, x1, y1],
    "page_idx": 1
  },
  {
    "type": "equation",
    "text": "E = mc^2",
    "text_format": "latex",
    "img_path": "images/equation_001.png",
    "bbox": [x0, y0, x1, y1],
    "page_idx": 2
  },
  {
    "type": "code",
    "sub_type": "code",
    "code_body": "def hello():\n    print('world')",
    "code_caption": [],
    "code_footnote": [],
    "bbox": [x0, y0, x1, y1],
    "page_idx": 2
  }
]
```

#### Content List v1 字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `type` | string | 块类型（见下方类型表） |
| `text` | string | 文本内容（`text`/`equation` 类型有） |
| `text_level` | int | 标题级别 1-6（仅 `title` 类型） |
| `text_format` | string | `"latex"`（仅 `equation` 类型） |
| `img_path` | string | 图片相对路径（`image`/`table`/`chart`/`equation`） |
| `table_body` | string | HTML 表格（仅 `table` 类型） |
| `code_body` | string | 代码内容（仅 `code` 类型） |
| `list_items` | string[] | 列表项（仅 `list` + `ref_text` 子类型） |
| `*_caption` | string[] | 图注/表注（`image_caption`、`table_caption`、`chart_caption`、`code_caption`） |
| `*_footnote` | string[] | 脚注（`image_footnote` 等） |
| `bbox` | [float, float, float, float] | 边界框坐标 `[x0, y0, x1, y1]` |
| `page_idx` | int | 所在页码（0-indexed） |

### 3.5 Content List v2 JSON（`{stem}_content_list_v2.json`）

v2 比 v1 粒度更细，类型更丰富，增加了 span 级信息：

```json
[
  {
    "type": "paragraph",
    "content": {
      "paragraph_content": [
        {"type": "text", "content": "普通文本", "bbox": [x0, y0, x1, y1]},
        {"type": "equation_inline", "content": "E=mc^2", "bbox": [x0, y0, x1, y1]},
        {"type": "phonetic", "content": "zhù yīn", "bbox": [x0, y0, x1, y1]}
      ]
    },
    "bbox": [x0, y0, x1, y1]
  },
  {
    "type": "title",
    "content": {
      "title_content": [{"type": "text", "content": "第一章 概述"}],
      "level": 1
    },
    "bbox": [x0, y0, x1, y1]
  },
  {
    "type": "list",
    "content": {
      "list_type": "text_list",
      "attribute": "unordered",
      "list_items": [
        {"item_type": "text", "item_content": [{"type": "text", "content": "列表项1"}]},
        {"item_type": "text", "item_content": [{"type": "text", "content": "列表项2"}]}
      ]
    },
    "bbox": [x0, y0, x1, y1]
  },
  {
    "type": "image",
    "content": {
      "image_path": "images/image_001.png",
      "image_caption": [...],
      "image_footnote": [...]
    },
    "bbox": [x0, y0, x1, y1]
  },
  {
    "type": "table",
    "content": {
      "table_type": "complex_table",
      "table_html": "<table>...</table>",
      "table_screenshot": "images/table_001.png",
      "table_caption": [...],
      "table_footnote": [...]
    },
    "bbox": [x0, y0, x1, y1]
  },
  {
    "type": "equation_interline",
    "content": {
      "equation_content": "$$E = mc^2$$",
      "equation_format": "latex",
      "equation_image": "images/eq_001.png"
    },
    "bbox": [x0, y0, x1, y1]
  },
  {
    "type": "code",
    "content": {
      "code_language": "python",
      "code_content": "def hello():\n    print('world')",
      "code_caption": [...],
      "code_footnote": [...]
    },
    "bbox": [x0, y0, x1, y1]
  }
]
```

#### Content List v2 新增块类型

| 类型 | 说明 |
|------|------|
| `title` | 标题（含 `level`） |
| `paragraph` | 段落（含 span 级子元素） |
| `list` | 列表（区分 `text_list` / `reference_list`，含有序/无序属性） |
| `index` | 索引列表 |
| `image` | 图片（含截图 + 图注 + 脚注） |
| `table` | 表格（区分 `simple_table` / `complex_table`，HTML + 截图） |
| `chart` | 图表（截图 + 标题 + 脚注） |
| `equation_interline` | 行间公式（LaTeX + 截图） |
| `code` | 代码块（语言 + 内容 + 标题） |
| `algorithm` | 算法伪代码 |
| `page_header` | 页眉 |
| `page_footer` | 页脚 |
| `page_number` | 页码 |
| `page_aside_text` | 边注/旁注文本 |
| `page_footnote` | 页脚注 |

#### Content List v2 Span 级别子类型

段落（`paragraph_content`）和标题（`title_content`）内部是 span 数组：

| Span 类型 | 说明 |
|-----------|------|
| `text` | 普通文本 |
| `equation_inline` | 行内公式 |
| `code_inline` | 行内代码 |
| `phonetic` | 注音（如中文拼音） |
| `md` | Markdown 标记字符 |

### 3.6 Middle JSON（`{stem}_middle.json`）

中间表示的顶层结构：

```json
[
  {
    "page_idx": 0,
    "page_size": [595.0, 842.0],
    "para_blocks": [
      {
        "type": "title",
        "bbox": [x0, y0, x1, y1],
        "blocks": [...],
        "lines": [
          {
            "spans": [
              {"type": "text", "content": "...", "bbox": [...]}
            ]
          }
        ]
      }
    ],
    "discarded_blocks": [...]
  }
]
```

这是模型输出到最终 Markdown/Content List 之间的中间产物，保留了所有检测到的块、行、span 的完整坐标和内容。

---

## 4. HTTP API 接口

### 4.1 启动服务

```bash
mineru-api --host 127.0.0.1 --port 8000
```

### 4.2 端点

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/file_parse` | 同步解析（等待结果返回） |
| `POST` | `/tasks` | 异步解析（返回 `task_id`） |
| `GET` | `/tasks/{task_id}` | 查询任务状态 |
| `GET` | `/tasks/{task_id}/result` | 获取解析结果 |
| `GET` | `/health` | 健康检查 |

### 4.3 请求格式（multipart/form-data）

| 字段 | 说明 |
|------|------|
| `files` | 上传文件（可多文件） |
| `backend` | 后端选择 |
| `method` | 解析方法 |
| `lang` | OCR 语言 |
| `start_page_id` | 起始页 |
| `end_page_id` | 结束页 |
| `formula_enable` | 公式开关 |
| `table_enable` | 表格开关 |
| `response_format_zip` | 是否返回 ZIP（`true`/`false`） |

### 4.4 响应格式（JSON）

```json
{
  "md_content": "# 标题\n\n正文内容...",
  "middle_json": {...},
  "model_output": {...},
  "content_list": [...],
  "content_list_v2": [...],
  "images": {
    "image_001.png": "<base64>",
    "image_002.png": "<base64>"
  }
}
```

若 `response_format_zip=true`，则返回 ZIP 文件，结构与本地目录输出一致。

---

## 5. 处理流程图

```
输入文件/目录
    │
    ├── PDF (.pdf) ─────────────────────────────┐
    │                                            │
    ├── 图片 (.png/.jpg/...) ──→ 内存中转PDF ───┤
    │                                            ▼
    ├── DOCX (.docx) ──→ Office 后端 ──→ office_middle_json
    │                                            │
    ├── PPTX (.pptx) ──→ Office 后端 ──→ office_middle_json
    │                                            │
    └── XLSX (.xlsx) ──→ Office 后端 ──→ office_middle_json
                                                 │
                    ┌────────────────────────────┤
                    ▼                            │
            PDF 解析后端                          │
         (pipeline / vlm / hybrid)               │
                    │                            │
                    ▼                            ▼
              pipeline_middle_json      office_middle_json
                    │                            │
                    └──────────┬─────────────────┘
                               ▼
                    union_make(MakeMode)
                               │
               ┌───────────────┼───────────────┐
               ▼               ▼               ▼
            .md         _content_list    _content_list_v2
         (Markdown)        .json             .json

           附加输出：_middle.json, _model.json, images/, _origin.pdf, _layout.pdf, _span.pdf
```

---

## 6. 对 GraphRAG 使用建议

1. **输入**：将待处理的文档（PDF / DOCX / PPTX / XLSX）放入一个目录，使用 `mineru -p ./docs/ -o ./parsed/` 批量处理
2. **Markdown 输出**：读取 `{stem}.md` 作为 GraphRAG 的文本输入——MinerU 已将表格渲染为 HTML、公式渲染为 LaTeX、图片保留为本地引用
3. **结构化输出**：如需结构化信息（坐标、类型标注），读取 `{stem}_content_list_v2.json` 或 `{stem}_middle.json`
4. **图片处理**：`images/` 目录中的提取图片可用于多模态 GraphRAG（配合 VLM 做图片理解）
5. **NLP 模式**：如仅需纯文本（不需要图片路径和 HTML 表格），使用 `MakeMode.NLP_MD`
