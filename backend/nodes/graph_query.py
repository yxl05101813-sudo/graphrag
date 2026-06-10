"""
图谱查询节点
提供图统计、节点搜索、节点详情+邻居查询
"""
from neo4j import GraphDatabase
from backend.config import NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD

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
            r = s.run("""
                MATCH (d:Device) WITH count(d) AS devices
                MATCH (f:Fault) WITH devices, count(f) AS faults
                MATCH (s:Solution) WITH devices, faults, count(s) AS solutions
                MATCH (:Device)-[r1:HAS_FAULT]->(:Fault) WITH devices, faults, solutions, count(r1) AS hf
                MATCH (:Fault)-[r2:SOLVED_BY]->(:Solution)
                RETURN devices, faults, solutions, hf, count(r2) AS sb
            """).single()
            return {
                "success": True,
                "data": {
                    "nodes": {"device": r["devices"], "fault": r["faults"], "solution": r["solutions"]},
                    "relations": {"has_fault": r["hf"], "solved_by": r["sb"]},
                },
            }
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
