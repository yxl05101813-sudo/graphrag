"""
规范5：完整流水线编排
串联 MinerU → LangExtract → Neo4j → Agent 四节点
输入：文件路径 + 问题
输出：{success, data: {file_name, pipeline_steps, total_time_ms, question, answer}}
"""
import time

from backend.nodes.mineru_parse import parse
from backend.nodes.langextract_extract import extract
from backend.nodes.neo4j_ingest import ingest
from backend.nodes.agent_query import query


def run(file_path: str, question: str, **options) -> dict:
    start = time.time()
    steps = {}

    # 步骤1：MinerU 解析
    parse_result = parse(file_path, **options)
    steps["parse"] = {
        "status": "ok" if parse_result["success"] else "error",
        "time_ms": parse_result.get("data", {}).get("parse_time_ms", 0),
    }
    if parse_result["success"]:
        steps["parse"]["output_preview"] = (
            parse_result["data"]["markdown_text"][:200]
        )
    else:
        steps["parse"]["error"] = parse_result.get("error", {}).get("message", "")

    if not parse_result["success"]:
        steps["extract"] = {"status": "skipped"}
        steps["ingest"] = {"status": "skipped"}
        steps["query"] = {"status": "skipped"}
        return _build_response(file_path, question, steps, start)

    markdown_text = parse_result["data"]["markdown_text"]

    # 步骤2：LangExtract 抽取
    extract_result = extract(markdown_text, **options)
    steps["extract"] = {
        "status": "ok" if extract_result["success"] else "error",
        "time_ms": extract_result.get("data", {}).get("stats", {}).get("extract_time_ms", 0),
    }
    if extract_result["success"]:
        stats = extract_result["data"]["stats"]
        steps["extract"]["entity_count"] = stats["entity_count"]
        steps["extract"]["relation_count"] = stats["relation_count"]
    else:
        steps["extract"]["error"] = extract_result.get("error", {}).get("message", "")

    if not extract_result["success"]:
        steps["ingest"] = {"status": "skipped"}
        steps["query"] = {"status": "skipped"}
        return _build_response(file_path, question, steps, start)

    extractions = extract_result["data"]["extractions"]
    document_id = extract_result["data"]["document_id"]

    # 步骤3：Neo4j 入库
    ingest_result = ingest(extractions, document_id)
    steps["ingest"] = {
        "status": "ok" if ingest_result["success"] else "error",
        "time_ms": ingest_result.get("data", {}).get("ingest_time_ms", 0),
    }
    if ingest_result["success"]:
        nc = ingest_result["data"]["nodes_created"]
        rc = ingest_result["data"]["relations_created"]
        steps["ingest"]["nodes_created"] = nc
        steps["ingest"]["relations_created"] = rc
    else:
        steps["ingest"]["error"] = ingest_result.get("error", {}).get("message", "")

    if not ingest_result["success"]:
        steps["query"] = {"status": "skipped"}
        return _build_response(file_path, question, steps, start)

    # 步骤4：Agent 问答
    query_result = query(question, **options)
    steps["query"] = {
        "status": "ok" if query_result["success"] else "error",
        "time_ms": query_result.get("data", {}).get("query_time_ms", 0),
    }
    if query_result["success"]:
        steps["query"]["tool_calls"] = [
            {"tool": tc["tool"], "args": tc["args"]}
            for tc in query_result["data"].get("tool_calls", [])
        ]
        answer = query_result["data"]["answer"]
    else:
        steps["query"]["error"] = query_result.get("error", {}).get("message", "")
        answer = ""

    return _build_response(file_path, question, steps, start, answer)


def _build_response(
    file_path: str,
    question: str,
    steps: dict,
    start: float,
    answer: str = "",
) -> dict:
    import os
    total_ms = int((time.time() - start) * 1000)
    return {
        "success": any(s.get("status") == "ok" for s in steps.values()),
        "data": {
            "file_name": os.path.basename(file_path),
            "pipeline_steps": steps,
            "total_time_ms": total_ms,
            "question": question,
            "answer": answer,
        },
    }
