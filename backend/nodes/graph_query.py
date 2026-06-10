"""
图谱查询节点
提供图统计、节点搜索、节点详情+邻居查询
"""
from neo4j import GraphDatabase
from config import NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD

_driver = None


def _get_driver():
    global _driver
    if _driver is None:
        _driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USERNAME, NEO4J_PASSWORD))
    return _driver


def stats() -> dict:
    try:
        driver = _get_driver()
        with driver.session() as s:
            devices = s.run("MATCH (d:Device) RETURN count(d) AS c").single()["c"]
            faults = s.run("MATCH (f:Fault) RETURN count(f) AS c").single()["c"]
            solutions = s.run("MATCH (s:Solution) RETURN count(s) AS c").single()["c"]
            hf = s.run("MATCH (:Device)-[r:HAS_FAULT]->(:Fault) RETURN count(r) AS c").single()["c"]
            sb = s.run("MATCH (:Fault)-[r:SOLVED_BY]->(:Solution) RETURN count(r) AS c").single()["c"]
            docs = s.run("MATCH (d:Document) RETURN count(d) AS c").single()["c"]
            return {
                "success": True,
                "data": {
                    "nodes": {"device": devices, "fault": faults, "solution": solutions},
                    "relations": {"has_fault": hf, "solved_by": sb},
                    "documents": docs,
                },
            }
    except Exception as e:
        return {"success": False, "error": {"code": "GRAPH_ERROR", "message": str(e)}}


def get_all() -> dict:
    """返回全图数据：所有节点和关系，用于前端力导向图渲染"""
    try:
        driver = _get_driver()
        with driver.session() as s:
            nodes_result = s.run("""
                MATCH (n)
                WHERE n:Device OR n:Fault OR n:Solution
                RETURN n.name AS name, n.description AS description, n.action AS action,
                       labels(n)[0] AS type, n.doc_id AS doc_id
            """)
            nodes = []
            for rec in nodes_result:
                name = rec["name"] or rec["description"] or rec["action"] or ""
                if name:
                    nodes.append({
                        "id": name,
                        "name": name,
                        "type": rec["type"],
                    })
            edges_result = s.run("""
                MATCH (a)-[r]->(b)
                WHERE (a:Device OR a:Fault OR a:Solution)
                  AND (b:Device OR b:Fault OR b:Solution)
                RETURN a.name AS from_name, a.description AS from_desc, a.action AS from_action,
                       b.name AS to_name, b.description AS to_desc, b.action AS to_action,
                       type(r) AS rel_type
            """)
            edges = []
            for rec in edges_result:
                from_id = rec["from_name"] or rec["from_desc"] or rec["from_action"] or ""
                to_id = rec["to_name"] or rec["to_desc"] or rec["to_action"] or ""
                if from_id and to_id:
                    edges.append({
                        "from": from_id,
                        "to": to_id,
                        "type": rec["rel_type"],
                    })
            return {"success": True, "data": {"nodes": nodes, "edges": edges}}
    except Exception as e:
        return {"success": False, "error": {"code": "GRAPH_ERROR", "message": str(e)}}


def search(query: str) -> dict:
    try:
        driver = _get_driver()
        with driver.session() as s:
            r = s.run("""
                MATCH (n)
                WHERE (n:Device OR n:Fault OR n:Solution)
                  AND (n.name CONTAINS $q OR n.description CONTAINS $q OR n.action CONTAINS $q)
                WITH n, labels(n) AS lbls
                OPTIONAL MATCH (n)-[r]-()
                RETURN n.name AS name, n.description AS description, n.action AS action,
                       lbls[0] AS type, count(r) AS rel_count
                LIMIT 20
            """, q=query)
            nodes = []
            for rec in r:
                nodes.append({
                    "name": rec["name"] or rec["description"] or rec["action"] or "",
                    "type": rec["type"],
                    "relations": rec["rel_count"],
                })
            return {"success": True, "data": {"nodes": nodes}}
    except Exception as e:
        return {"success": False, "error": {"code": "GRAPH_ERROR", "message": str(e)}}


def list_uploads(limit: int = 50) -> dict:
    """返回历史上传记录列表"""
    try:
        driver = _get_driver()
        with driver.session() as s:
            r = s.run("""
                MATCH (d:Document)
                RETURN d
                ORDER BY d.uploaded_at DESC
                LIMIT $limit
            """, limit=limit)
            uploads = []
            for rec in r:
                d = rec["d"]
                uploads.append({
                    "id": d.get("id", ""),
                    "file_name": d.get("file_name", ""),
                    "uploaded_at": d.get("uploaded_at", ""),
                    "device_count": d.get("device_count", 0),
                    "fault_count": d.get("fault_count", 0),
                    "solution_count": d.get("solution_count", 0),
                    "has_fault_count": d.get("has_fault_count", 0),
                    "solved_by_count": d.get("solved_by_count", 0),
                })
            return {"success": True, "data": {"uploads": uploads}}
    except Exception as e:
        return {"success": False, "error": {"code": "GRAPH_ERROR", "message": str(e)}}


def get_upload(document_id: str) -> dict:
    """返回单个上传记录的详细信息，包含关联实体"""
    try:
        driver = _get_driver()
        with driver.session() as s:
            doc_rec = s.run(
                "MATCH (d:Document {id: $id}) RETURN d", id=document_id
            ).single()
            if not doc_rec:
                return {"success": False, "error": {"code": "NOT_FOUND", "message": f"未找到上传记录: {document_id}"}}
            d = doc_rec["d"]
            document = {
                "id": d.get("id", ""),
                "file_name": d.get("file_name", ""),
                "uploaded_at": d.get("uploaded_at", ""),
                "device_count": d.get("device_count", 0),
                "fault_count": d.get("fault_count", 0),
                "solution_count": d.get("solution_count", 0),
                "has_fault_count": d.get("has_fault_count", 0),
                "solved_by_count": d.get("solved_by_count", 0),
            }
            entities = s.run("""
                MATCH (d:Document {id: $id})<-[:BELONGS_TO]-(n)
                RETURN labels(n)[0] AS type, count(n) AS count
            """, id=document_id)
            entity_list = [{"type": rec["type"], "count": rec["count"]} for rec in entities]
            return {"success": True, "data": {"document": document, "entities": entity_list}}
    except Exception as e:
        return {"success": False, "error": {"code": "GRAPH_ERROR", "message": str(e)}}


def delete_upload(document_id: str) -> dict:
    """删除上传记录（保留实体节点，只删 Document + BELONGS_TO 边）"""
    try:
        driver = _get_driver()
        with driver.session() as s:
            r = s.run(
                "MATCH (d:Document {id: $id}) DETACH DELETE d RETURN count(d) AS deleted",
                id=document_id,
            ).single()
            if not r or r["deleted"] == 0:
                return {"success": False, "error": {"code": "NOT_FOUND", "message": f"未找到上传记录: {document_id}"}}
            return {"success": True, "data": {"deleted": document_id}}
    except Exception as e:
        return {"success": False, "error": {"code": "GRAPH_ERROR", "message": str(e)}}


def node_detail(name: str) -> dict:
    try:
        driver = _get_driver()
        with driver.session() as s:
            # 获取节点本身
            r = s.run("""
                MATCH (n)
                WHERE (n.name = $name OR n.description = $name OR n.action = $name)
                WITH n, labels(n) AS lbls
                RETURN n.name AS name, n.description AS description,
                       n.action AS action, n.cause AS cause, n.result AS result,
                       lbls[0] AS type
                LIMIT 1
            """, name=name).single()
            if not r:
                return {"success": False, "error": {"code": "NOT_FOUND", "message": f"未找到节点: {name}"}}

            node = {
                "name": r["name"] or r["description"] or r["action"] or name,
                "type": r["type"],
                "properties": {},
            }
            for key in ("description", "action", "cause", "result"):
                val = r.get(key)
                if val:
                    node["properties"][key] = val

            # 获取邻居
            neighbors_result = s.run("""
                MATCH (n)-[r]-(m)
                WHERE (n.name = $name OR n.description = $name OR n.action = $name)
                RETURN DISTINCT labels(m)[0] AS type,
                       m.name AS m_name, m.description AS m_desc, m.action AS m_action,
                       type(r) AS rel_type, startNode(r) = n AS is_out
                LIMIT 50
            """, name=name)

            neighbors = []
            for nr in neighbors_result:
                neighbors.append({
                    "name": nr["m_name"] or nr["m_desc"] or nr["m_action"] or "",
                    "type": nr["type"],
                    "relation": nr["rel_type"],
                    "direction": "out" if nr["is_out"] else "in",
                })

            return {"success": True, "data": {"node": node, "neighbors": neighbors}}
    except Exception as e:
        return {"success": False, "error": {"code": "GRAPH_ERROR", "message": str(e)}}
