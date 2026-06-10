"""
规范2：LangExtract 抽取节点
输入：Markdown 文本 (string)
输出：{success, data: {document_id, extractions[], stats}}
"""
import sys
import time

from backend.config import DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL, LANGExtract_PATH

sys.path.insert(0, LANGExtract_PATH)

import langextract as lx
from langextract.data import ExampleData, Extraction
from langextract.factory import ModelConfig


_FEWSHOT_EXAMPLES = [
    ExampleData(
        text=(
            "设备名称：服务器B\n"
            "故障现象：内存使用率达到98%，服务响应超时\n"
            "解决方案：增加内存至64GB后使用率降至40%，服务恢复正常"
        ),
        extractions=[
            Extraction(
                extraction_class="Device",
                extraction_text="服务器B",
                attributes={"name": "服务器B"},
            ),
            Extraction(
                extraction_class="Fault",
                extraction_text="内存使用率达到98%，服务响应超时",
                attributes={"device": "服务器B", "cause": "内存不足"},
            ),
            Extraction(
                extraction_class="Solution",
                extraction_text="增加内存至64GB",
                attributes={"action": "扩容内存", "result": "使用率降至40%"},
            ),
            Extraction(
                extraction_class="has_fault",
                extraction_text="服务器B",
                attributes={"from": "服务器B", "to": "内存使用率达到98%，服务响应超时"},
            ),
            Extraction(
                extraction_class="solved_by",
                extraction_text="内存使用率达到98%，服务响应超时",
                attributes={
                    "from": "内存使用率达到98%，服务响应超时",
                    "to": "增加内存至64GB",
                },
            ),
        ],
    ),
]

_MODEL_CONFIG = ModelConfig(
    model_id="deepseek-chat",
    provider="openai",
    provider_kwargs={
        "api_key": DEEPSEEK_API_KEY,
        "base_url": DEEPSEEK_BASE_URL,
    },
)


def extract(text: str, **options) -> dict:
    if not text or not text.strip():
        return _error("输入文本为空", "EXTRACT_EMPTY")

    temperature = options.get("temperature", 0.0)
    max_char_buffer = options.get("max_char_buffer", 2000)

    start = time.time()
    try:
        result = lx.extract(
            text_or_documents=text,
            prompt_description=(
                "从IT运维日志中提取实体和关系。"
                "实体类型: Device(设备名称), Fault(故障现象), Solution(解决方案)。"
                "关系类型: has_fault(设备→故障), solved_by(故障→解决方案)。"
            ),
            examples=_FEWSHOT_EXAMPLES,
            config=_MODEL_CONFIG,
            max_char_buffer=max_char_buffer,
            temperature=temperature,
            use_schema_constraints=False,
            show_progress=False,
        )
    except Exception as e:
        return _error(f"LangExtract 抽取失败: {e}", "EXTRACT_FAILED")

    extractions = []
    entity_count = {"Device": 0, "Fault": 0, "Solution": 0}
    relation_count = {"has_fault": 0, "solved_by": 0}

    for ext in (result.extractions or []):
        item = {
            "extraction_class": ext.extraction_class,
            "extraction_text": ext.extraction_text,
            "extraction_index": ext.extraction_index,
            "group_index": ext.group_index,
            "description": ext.description,
            "attributes": ext.attributes,
            "char_interval": (
                {"start_pos": ext.char_interval.start_pos, "end_pos": ext.char_interval.end_pos}
                if ext.char_interval
                else None
            ),
            "alignment_status": (
                ext.alignment_status.value if ext.alignment_status else None
            ),
        }
        extractions.append(item)

        cls = ext.extraction_class
        if cls in entity_count:
            entity_count[cls] += 1
        elif cls in relation_count:
            relation_count[cls] += 1

    if not extractions:
        return _error("抽取结果为空：未提取到实体或关系", "EXTRACT_EMPTY")

    elapsed_ms = int((time.time() - start) * 1000)
    return {
        "success": True,
        "data": {
            "document_id": result.document_id,
            "extractions": extractions,
            "stats": {
                "entity_count": entity_count,
                "relation_count": relation_count,
                "extract_time_ms": elapsed_ms,
            },
        },
    }


def _error(message: str, code: str) -> dict:
    return {"success": False, "error": {"code": code, "message": message}}
