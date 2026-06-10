"""
规范3：Neo4j 入库节点
输入：extractions[] (JSON array) + document_id (可选) + file_name (可选)
输出：{success, data: {document_id, nodes_created, relations_created, ingest_time_ms}}
"""
import time
import uuid
from datetime import datetime, timezone

from neo4j import GraphDatabase

from config import NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD

_driver = None


def _get_driver():
    global _driver
    if _driver is None:
        _driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USERNAME, NEO4J_PASSWORD))
    return _driver


def ingest(extractions: list, document_id: str = "", file_name: str = "") -> dict:
    if not extractions:
        return _error("extractions 数组为空", "VALIDATION_ERROR")

    start = time.time()

    # 分类收集
    devices = {}
    faults = {}
    solutions = {}
    has_fault_rels = []
    solved_by_rels = []

    for ext in extractions:
        cls = ext.get("extraction_class", "")
        text = ext.get("extraction_text", "")
        attrs = ext.get("attributes") or {}

        if cls == "Device":
            name = attrs.get("name", text)
            devices[name] = attrs
        elif cls == "Fault":
            faults[text] = attrs
        elif cls == "Solution":
            solutions[text] = attrs
        elif cls == "has_fault":
            has_fault_rels.append((attrs.get("from", ""), attrs.get("to", "")))
        elif cls == "solved_by":
            solved_by_rels.append((attrs.get("from", ""), attrs.get("to", "")))

    nodes_created = {"device": 0, "fault": 0, "solution": 0}
    relations_created = {"has_fault": 0, "solved_by": 0}
    doc_uuid = document_id or str(uuid.uuid4())

    try:
        driver = _get_driver()
        with driver.session() as session:
            doc_id = document_id or ""

            # 写入 Device 节点
            for name in devices:
                result = session.run(
                    "MERGE (d:Device {name: $name}) "
                    "SET d.doc_id = coalesce(d.doc_id, $doc_id) "
                    "RETURN d",
                    name=name, doc_id=doc_id,
                )
                if result.single():
                    nodes_created["device"] += 1

            # 写入 Fault 节点
            for text, attrs in faults.items():
                result = session.run(
                    "MERGE (f:Fault {description: $desc}) "
                    "SET f.cause = $cause, f.doc_id = coalesce(f.doc_id, $doc_id) "
                    "RETURN f",
                    desc=text,
                    cause=attrs.get("cause", ""),
                    doc_id=doc_id,
                )
                if result.single():
                    nodes_created["fault"] += 1

            # 写入 Solution 节点
            for text, attrs in solutions.items():
                result = session.run(
                    "MERGE (s:Solution {action: $action}) "
                    "SET s.result = $result, s.doc_id = coalesce(s.doc_id, $doc_id) "
                    "RETURN s",
                    action=text,
                    result=attrs.get("result", ""),
                    doc_id=doc_id,
                )
                if result.single():
                    nodes_created["solution"] += 1

            # 写入 HAS_FAULT 关系
            for device_name, fault_text in has_fault_rels:
                if not device_name or not fault_text:
                    continue
                result = session.run(
                    """
                    MATCH (d:Device {name: $device_name})
                    MATCH (f:Fault)
                    WHERE f.description CONTAINS $fault_text OR $fault_text CONTAINS f.description
                    MERGE (d)-[:HAS_FAULT]->(f)
                    RETURN d, f
                    """,
                    device_name=device_name,
                    fault_text=fault_text,
                )
                if result.single():
                    relations_created["has_fault"] += 1

            # 写入 SOLVED_BY 关系
            for fault_text, solution_text in solved_by_rels:
                if not fault_text or not solution_text:
                    continue
                result = session.run(
                    """
                    MATCH (f:Fault)
                    WHERE f.description CONTAINS $fault_text OR $fault_text CONTAINS f.description
                    MATCH (s:Solution)
                    WHERE s.action CONTAINS $solution_text OR $solution_text CONTAINS s.action
                    MERGE (f)-[:SOLVED_BY]->(s)
                    RETURN f, s
                    """,
                    fault_text=fault_text,
                    solution_text=solution_text,
                )
                if result.single():
                    relations_created["solved_by"] += 1

            # 创建 Document 节点
            fn = file_name or document_id or doc_uuid
            now_iso = datetime.now(timezone.utc).isoformat()
            session.run("""
                MERGE (d:Document {id: $doc_id})
                SET d.file_name = $file_name,
                    d.uploaded_at = $uploaded_at,
                    d.device_count = $device_count,
                    d.fault_count = $fault_count,
                    d.solution_count = $solution_count,
                    d.has_fault_count = $has_fault_count,
                    d.solved_by_count = $solved_by_count
            """,
                doc_id=doc_uuid,
                file_name=fn,
                uploaded_at=now_iso,
                device_count=nodes_created["device"],
                fault_count=nodes_created["fault"],
                solution_count=nodes_created["solution"],
                has_fault_count=relations_created["has_fault"],
                solved_by_count=relations_created["solved_by"],
            )

            # 关联实体节点到 Document
            for dname in devices:
                session.run(
                    "MATCH (d:Document {id: $did}) MATCH (e:Device {name: $n}) MERGE (e)-[:BELONGS_TO]->(d)",
                    did=doc_uuid, n=dname,
                )
            for fdesc in faults:
                session.run(
                    "MATCH (d:Document {id: $did}) MATCH (e:Fault {description: $n}) MERGE (e)-[:BELONGS_TO]->(d)",
                    did=doc_uuid, n=fdesc,
                )
            for sact in solutions:
                session.run(
                    "MATCH (d:Document {id: $did}) MATCH (e:Solution {action: $n}) MERGE (e)-[:BELONGS_TO]->(d)",
                    did=doc_uuid, n=sact,
                )

    except Exception as e:
        return _error(f"Neo4j 写入失败: {e}", "INGEST_FAILED")

    elapsed_ms = int((time.time() - start) * 1000)
    return {
        "success": True,
        "data": {
            "document_id": doc_uuid,
            "nodes_created": {
                "device": nodes_created["device"],
                "fault": nodes_created["fault"],
                "solution": nodes_created["solution"],
                "total": sum(nodes_created.values()),
            },
            "relations_created": {
                "has_fault": relations_created["has_fault"],
                "solved_by": relations_created["solved_by"],
                "total": sum(relations_created.values()),
            },
            "ingest_time_ms": elapsed_ms,
        },
    }


def check_connection() -> bool:
    try:
        _get_driver().verify_connectivity()
        return True
    except Exception:
        return False


def _error(message: str, code: str) -> dict:
    return {"success": False, "error": {"code": code, "message": message}}
