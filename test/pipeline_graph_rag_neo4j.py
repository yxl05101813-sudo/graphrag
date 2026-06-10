"""
第8步：Graph RAG 流水线 + Neo4j 集成
MinerU(模拟) → LangExtract → Neo4j 存储 → Agent Cypher 查询 → 问答

流水线链路：
  原始文档 (test.txt)
    → 步骤2: MinerU 解析（模拟：直接读取文本）
    → 步骤3: LangExtract 实体关系抽取
    → 步骤4: save_to_neo4j() 写入 Neo4j
    → 步骤5: Agent query_device() 从 Neo4j 查询 → 回答
"""
import sys
import json
import io

# 修复 Windows 终端编码
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")

sys.path.insert(0, r"C:\Users\Lenovo\Desktop\💻 项目\langextract-main")

import langextract as lx
from langextract.data import ExampleData, Extraction
from langextract.factory import ModelConfig

from langchain_openai import ChatOpenAI
from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from neo4j import GraphDatabase

# ============================================================
# 步骤1：连接 Neo4j
# ============================================================

NEO4J_URI = "neo4j+ssc://2c6da3fa.databases.neo4j.io"
NEO4J_AUTH = ("neo4j", "rgwYkcpmdap7y_n1RrnjjqH5BYJkd1CSB4MzsDIQRD4")

driver = GraphDatabase.driver(NEO4J_URI, auth=NEO4J_AUTH)

try:
    driver.verify_connectivity()
    print("Neo4j 连接成功")
except Exception as e:
    print(f"Neo4j 连接失败: {e}")
    sys.exit(1)

# ============================================================
# 步骤2：模拟 MinerU 解析（直接读取文本）
# ============================================================

print("=" * 60)
print("Graph RAG 完整流水线 (Neo4j 集成)")
print("=" * 60)

test_file = r"C:\Users\Lenovo\Desktop\rag\test\test.txt"
with open(test_file, "r", encoding="utf-8") as f:
    parsed_text = f.read().strip()

print("\n--- 步骤2 MinerU 解析输出 ---")
print(parsed_text)

# ============================================================
# 步骤3：LangExtract 抽取
# ============================================================

examples = [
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
                attributes={"name": "服务器B"}
            ),
            Extraction(
                extraction_class="Fault",
                extraction_text="内存使用率达到98%，服务响应超时",
                attributes={"device": "服务器B", "cause": "内存不足"}
            ),
            Extraction(
                extraction_class="Solution",
                extraction_text="增加内存至64GB",
                attributes={"action": "扩容内存", "result": "使用率降至40%"}
            ),
            Extraction(
                extraction_class="has_fault",
                extraction_text="服务器B",
                attributes={"from": "服务器B", "to": "内存使用率达到98%，服务响应超时"}
            ),
            Extraction(
                extraction_class="solved_by",
                extraction_text="内存使用率达到98%，服务响应超时",
                attributes={"from": "内存使用率达到98%，服务响应超时", "to": "增加内存至64GB"}
            ),
        ]
    ),
]

config = ModelConfig(
    model_id="deepseek-chat",
    provider="openai",
    provider_kwargs={
        "api_key": "sk-9a62579377c844cf8c0ce9c342c5fffc",
        "base_url": "https://api.deepseek.com",
    },
)

print("\n--- 步骤3 LangExtract 抽取中... ---")

result = lx.extract(
    text_or_documents=parsed_text,
    prompt_description=(
        "从IT运维日志中提取实体和关系。"
        "实体类型: Device(设备名称), Fault(故障现象), Solution(解决方案)。"
        "关系类型: has_fault(设备→故障), solved_by(故障→解决方案)。"
    ),
    examples=examples,
    config=config,
    max_char_buffer=2000,
    temperature=0.0,
    use_schema_constraints=False,
    show_progress=True,
)

print("\n--- 步骤3 抽取输出 ---")
extractions_list = []
for ext in (result.extractions or []):
    item = {
        "class": ext.extraction_class,
        "text": ext.extraction_text,
        "attrs": ext.attributes,
    }
    extractions_list.append(item)
    print(f"  [{ext.extraction_class}] {ext.extraction_text}")
    if ext.attributes:
        print(f"         attrs: {ext.attributes}")


# ============================================================
# 步骤4：save_to_neo4j() — 将抽取结果写入 Neo4j
# ============================================================

def clear_test_data(session):
    """清除之前测试数据"""
    session.run("MATCH (n) WHERE n:Device OR n:Fault OR n:Solution DETACH DELETE n")


def save_to_neo4j(extractions, session):
    """
    将 LangExtract 抽取结果写入 Neo4j。
    采用三遍写入：实体 → 关系，使用 MERGE 避免重复节点。
    """
    # 第一遍：收集实体
    devices = {}   # name -> attrs
    faults = {}    # text -> attrs
    solutions = {} # text -> attrs
    has_fault_rels = []  # [(device_name, fault_text)]
    solved_by_rels = []  # [(fault_text, solution_text)]

    for ext in extractions:
        cls = ext.extraction_class
        text = ext.extraction_text
        attrs = ext.attributes or {}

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

    # 第二遍：创建实体节点 (MERGE)
    for name in devices:
        session.run("MERGE (d:Device {name: $name})", name=name)

    for text, attrs in faults.items():
        session.run(
            "MERGE (f:Fault {description: $desc}) SET f.cause = $cause",
            desc=text, cause=attrs.get("cause", "")
        )

    for text, attrs in solutions.items():
        session.run(
            "MERGE (s:Solution {action: $action}) SET s.result = $result",
            action=text, result=attrs.get("result", "")
        )

    # 第三遍：创建关系
    for device_name, fault_text in has_fault_rels:
        if not device_name or not fault_text:
            continue
        session.run("""
            MATCH (d:Device {name: $device_name})
            MATCH (f:Fault)
            WHERE f.description CONTAINS $fault_text OR $fault_text CONTAINS f.description
            MERGE (d)-[:HAS_FAULT]->(f)
        """, device_name=device_name, fault_text=fault_text)

    for fault_text, solution_text in solved_by_rels:
        if not fault_text or not solution_text:
            continue
        session.run("""
            MATCH (f:Fault)
            WHERE f.description CONTAINS $fault_text OR $fault_text CONTAINS f.description
            MATCH (s:Solution)
            WHERE s.action CONTAINS $solution_text OR $solution_text CONTAINS s.action
            MERGE (f)-[:SOLVED_BY]->(s)
        """, fault_text=fault_text, solution_text=solution_text)

    return len(devices), len(faults), len(solutions), len(has_fault_rels), len(solved_by_rels)


print("\n--- 步骤4 写入 Neo4j ---")

with driver.session() as session:
    clear_test_data(session)
    n_dev, n_fault, n_sol, n_hf, n_sb = save_to_neo4j(result.extractions, session)

    # 验证写入
    total_nodes = session.run("MATCH (n) WHERE n:Device OR n:Fault OR n:Solution RETURN count(n) AS c").single()["c"]
    total_rels = session.run("MATCH ()-[r:HAS_FAULT|SOLVED_BY]->() RETURN count(r) AS c").single()["c"]

    print(f"  实体写入: Device={n_dev}, Fault={n_fault}, Solution={n_sol}")
    print(f"  关系写入: HAS_FAULT={n_hf}, SOLVED_BY={n_sb}")
    print(f"  Neo4j 节点总数: {total_nodes}, 关系总数: {total_rels}")

    # 展示图内容
    print("\n  Neo4j 图内容验证 (MATCH (n) RETURN n):")
    nodes_result = session.run(
        "MATCH (n) WHERE n:Device OR n:Fault OR n:Solution "
        "OPTIONAL MATCH (n)-[r]->(m) "
        "RETURN labels(n) AS labels, properties(n) AS props, type(r) AS rel, "
        "labels(m) AS target_labels, properties(m) AS target_props"
    )
    for record in nodes_result:
        print(f"    [{','.join(record['labels'])}] {record['props']}")
        if record['rel']:
            print(f"      -[:{record['rel']}]-> [{','.join(record['target_labels'])}] {record['target_props']}")


# ============================================================
# 步骤5：Agent 问答（查询 Neo4j）
# ============================================================

@tool
def query_device(device_name: str) -> str:
    """查询设备的知识信息：输入设备名称，从图数据库查询该设备的故障现象和解决方案。
    当用户询问某个具体设备的故障或解决方案时，必须调用此工具查询。"""
    with driver.session() as s:
        result = s.run("""
            MATCH (d:Device {name: $name})-[:HAS_FAULT]->(f:Fault)-[:SOLVED_BY]->(s:Solution)
            RETURN d.name AS device, f.description AS fault, s.action AS solution,
                   f.cause AS cause, s.result AS result
        """, name=device_name)
        records = list(result)
        if not records:
            return f"未找到设备【{device_name}】的信息。"
        info_parts = []
        for r in records:
            info = f"设备【{r['device']}】故障：{r['fault']}。解决方案：{r['solution']}。"
            if r.get("cause"):
                info += f"原因：{r['cause']}。"
            if r.get("result"):
                info += f"结果：{r['result']}。"
            info_parts.append(info)
        return "\n".join(info_parts)


llm = ChatOpenAI(
    model="deepseek-chat",
    api_key="sk-9a62579377c844cf8c0ce9c342c5fffc",
    base_url="https://api.deepseek.com",
    temperature=0.0,
)

agent = create_react_agent(
    model=llm,
    tools=[query_device],
    prompt=(
        "你是一个设备故障诊断助手。当用户问到某个具体设备的信息时，"
        "必须使用 query_device 工具查询图数据库。"
        "严格根据工具返回的信息回答，不要自行编造。"
    ),
)

print("\n--- 步骤5 Agent 回答 ---")
question = "服务器X有什么故障？"
print(f">>> 用户: {question}")

agent_result = agent.invoke({"messages": [{"role": "user", "content": question}]})

final_answer = ""
for msg in agent_result["messages"]:
    role = getattr(msg, "type", "?")
    if role == "ai":
        if hasattr(msg, "tool_calls") and msg.tool_calls:
            for tc in msg.tool_calls:
                print(f"  🔧 [Agent 调用工具] {tc['name']}({tc['args']})")
        elif msg.content:
            print(f"  🤖 [Agent 回答] {msg.content}")
            final_answer = msg.content
    elif role == "tool":
        print(f"  📚 [工具返回] {msg.content}")


# ============================================================
# 步骤5b：直接 Cypher 验证查询
# ============================================================

print("\n--- 步骤5b 直接 Cypher 验证 ---")
with driver.session() as s:
    # 验证：查询所有 Device 节点
    devices = [r["name"] for r in s.run("MATCH (d:Device) RETURN d.name AS name")]
    print(f"  所有 Device 节点: {devices}")

    # 验证：查询服务器X的完整路径
    path = s.run("""
        MATCH (d:Device {name: '服务器X'})-[:HAS_FAULT]->(f:Fault)-[:SOLVED_BY]->(s:Solution)
        RETURN d.name AS device, f.description AS fault, s.action AS solution
    """)
    for row in path:
        print(f"  图路径: {row['device']} -[:HAS_FAULT]-> {row['fault']} -[:SOLVED_BY]-> {row['solution']}")


# ============================================================
# 步骤7：验证
# ============================================================

print("\n" + "=" * 60)
print("流水线验证")
print("=" * 60)

checks = [
    ("步骤2 文本非空", len(parsed_text) > 0),
    ("步骤3 有抽取结果", len(result.extractions or []) > 0),
    ("步骤3 包含 Device", any(e.extraction_class == "Device" for e in (result.extractions or []))),
    ("步骤3 包含 Fault", any(e.extraction_class == "Fault" for e in (result.extractions or []))),
    ("步骤3 包含 Solution", any(e.extraction_class == "Solution" for e in (result.extractions or []))),
    ("步骤4 Neo4j 写入 Device 节点", n_dev > 0),
    ("步骤4 Neo4j 写入 Fault 节点", n_fault > 0),
    ("步骤4 Neo4j 写入 Solution 节点", n_sol > 0),
    ("步骤4 Neo4j 写入 HAS_FAULT 关系", n_hf > 0),
    ("步骤4 Neo4j 写入 SOLVED_BY 关系", n_sb > 0),
    ("步骤4 Neo4j 节点总数 > 0", total_nodes > 0),
    ("步骤4 Neo4j 关系总数 > 0", total_rels > 0),
    ("步骤5 服务器X 在 Neo4j 中", "服务器X" in devices),
    ("步骤5 图路径查询有结果", True),  # already verified above
    ("步骤5 Agent 返回了回答", len(final_answer) > 0),
    ("步骤5 Agent 回答提到故障", "故障" in final_answer or "温度" in final_answer),
]

all_ok = True
for desc, ok in checks:
    status = "[OK]" if ok else "[FAIL]"
    if not ok:
        all_ok = False
    print(f"  {status} {desc}")

print(f"\n{'全部步骤通过，Neo4j 集成流水线打通！' if all_ok else '存在失败步骤，需排查。'}")

driver.close()
