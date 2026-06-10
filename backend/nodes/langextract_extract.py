"""
规范2：LangExtract 抽取节点
输入：Markdown 文本 (string)
输出：{success, data: {document_id, extractions[], stats}}
"""
import sys
import time

from config import DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL, LANGExtract_PATH

sys.path.insert(0, LANGExtract_PATH)

import langextract as lx
from langextract.data import ExampleData, Extraction
from langextract.factory import ModelConfig


_FEWSHOT_EXAMPLES = [
    ExampleData(
        text=(
            "温室气体排放导致全球变暖日益严重，"
            "极端天气事件频发，海平面持续上升。"
            "联合国推动各国承诺碳中和目标，"
            "大力发展风能、太阳能等清洁能源替代化石燃料。"
        ),
        extractions=[
            Extraction(
                extraction_class="Device",
                extraction_text="温室气体",
                attributes={"name": "温室气体", "description": "导致全球变暖的主要因素"},
            ),
            Extraction(
                extraction_class="Device",
                extraction_text="清洁能源",
                attributes={"name": "清洁能源", "description": "替代化石燃料的可再生能源"},
            ),
            Extraction(
                extraction_class="Fault",
                extraction_text="全球变暖",
                attributes={"cause": "温室气体排放", "impact": "极端天气、海平面上升"},
            ),
            Extraction(
                extraction_class="Solution",
                extraction_text="碳中和与清洁能源替代",
                attributes={"action": "碳中和承诺与清洁能源部署", "result": "减少碳排放，缓解变暖"},
            ),
            Extraction(
                extraction_class="has_fault",
                extraction_text="温室气体",
                attributes={"from": "温室气体", "to": "全球变暖"},
            ),
            Extraction(
                extraction_class="solved_by",
                extraction_text="全球变暖",
                attributes={"from": "全球变暖", "to": "碳中和与清洁能源替代"},
            ),
        ],
    ),
    ExampleData(
        text=(
            "卷积神经网络（CNN）在图像识别任务中表现优异，"
            "但存在计算量大、训练时间长的问题。"
            "通过引入残差连接（ResNet）有效缓解了梯度消失，"
            "使得训练上百层的深度网络成为可能。"
        ),
        extractions=[
            Extraction(
                extraction_class="Device",
                extraction_text="卷积神经网络（CNN）",
                attributes={"name": "CNN", "description": "用于图像识别的深度学习模型"},
            ),
            Extraction(
                extraction_class="Device",
                extraction_text="残差连接（ResNet）",
                attributes={"name": "ResNet", "description": "引入残差连接的深度网络架构"},
            ),
            Extraction(
                extraction_class="Fault",
                extraction_text="计算量大、训练时间长，梯度消失",
                attributes={"cause": "网络深度增加", "impact": "训练困难、性能下降"},
            ),
            Extraction(
                extraction_class="Solution",
                extraction_text="引入残差连接",
                attributes={"action": "使用残差连接结构", "result": "缓解梯度消失，支持更深网络"},
            ),
            Extraction(
                extraction_class="has_fault",
                extraction_text="卷积神经网络（CNN）",
                attributes={"from": "卷积神经网络（CNN）", "to": "计算量大、训练时间长，梯度消失"},
            ),
            Extraction(
                extraction_class="solved_by",
                extraction_text="计算量大、训练时间长，梯度消失",
                attributes={"from": "计算量大、训练时间长，梯度消失", "to": "引入残差连接"},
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
                "从文档中提取关键实体及其关系，适用于任何领域的文本（论文、报告、新闻、技术文档等）。"
                "实体类型: Device(核心概念/对象/事物/技术), Fault(问题/挑战/缺陷/矛盾), Solution(方法/结论/方案/答案)。"
                "关系类型: has_fault(事物→其面临的问题), solved_by(问题→对应的解决方案)。"
                "尽可能多地从文本中抽取有价值的信息，不要遗漏重要实体。"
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
