"""
第7步：完整 Graph RAG 流水线
MinerU(模拟) → LangExtract → Agent 知识库 → Agent 问答

流水线链路：
  原始文档 (test.txt)
    → 步骤2: MinerU 解析（模拟：直接读取文本）
    → 步骤3: LangExtract 实体关系抽取
    → 步骤4: 转换为 Agent 知识库格式
    → 步骤5: Agent 工具检索 + 问答
"""
import sys
import json

sys.path.insert(0, r"C:\Users\Lenovo\Desktop\💻 项目\langextract-main")

import langextract as lx
from langextract.data import ExampleData, Extraction
from langextract.factory import ModelConfig

from langchain_openai import ChatOpenAI
from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

# ============================================================
# 步骤2：模拟 MinerU 解析（直接读取文本）
# ============================================================

print("=" * 60)
print("Graph RAG 完整流水线")
print("=" * 60)

test_file = r"C:\Users\Lenovo\Desktop\rag\test\test.txt"
with open(test_file, "r", encoding="utf-8") as f:
    parsed_text = f.read().strip()

print("\n--- 步骤2 MinerU 解析输出 ---")
print(parsed_text)

# ============================================================
# 步骤3：LangExtract 抽取
# ============================================================

# 少样本示例（与之前一致）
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
# 步骤4：LangExtract JSON → Agent 知识库 dict
# ============================================================

knowledge_base = {}

# 4a. 先收集所有实体
devices = {}   # name -> info
faults = {}    # fault_text -> info
solutions = {} # solution_text -> info

for ext in (result.extractions or []):
    cls = ext.extraction_class
    text = ext.extraction_text
    attrs = ext.attributes or {}

    if cls == "Device":
        name = attrs.get("name", text)
        devices[name] = {"type": "Device"}
    elif cls == "Fault":
        faults[text] = {"description": text, "device": attrs.get("device", "")}
    elif cls == "Solution":
        solutions[text] = {"description": text, "action": attrs.get("action", text)}

# 4b. 用关系连接 Device → Fault → Solution
# has_fault: from=device_name, to=fault_text
for ext in (result.extractions or []):
    if ext.extraction_class == "has_fault":
        attrs = ext.attributes or {}
        device_name = attrs.get("from", "")
        fault_text_key = attrs.get("to", "")
        if device_name in devices:
            # 从 faults dict 中匹配对应的 fault
            for fault_text, fault_info in faults.items():
                if fault_text_key in fault_text or fault_text in fault_text_key:
                    devices[device_name]["fault"] = fault_info["description"]

# solved_by: from=fault_text, to=solution_text
fault_to_solution = {}
for ext in (result.extractions or []):
    if ext.extraction_class == "solved_by":
        attrs = ext.attributes or {}
        fault_key = attrs.get("from", "")
        solution_key = attrs.get("to", "")
        fault_to_solution[fault_key] = solution_key

# 将 solution 关联到 device
for device_name, info in devices.items():
    fault_desc = info.get("fault", "")
    # 在 faults 中查找匹配的完整 fault text
    for fault_text, fault_info in faults.items():
        if fault_desc and (fault_desc in fault_text or fault_text in fault_desc):
            # 查找这个 fault 对应的 solution
            for fk, sk in fault_to_solution.items():
                if fault_text in fk or fk in fault_text:
                    for sol_text, sol_info in solutions.items():
                        if sk in sol_text or sol_text in sk:
                            info["solution"] = sol_info["action"]
                            break
                    break
            break

knowledge_base = devices

print("\n--- 步骤4 知识库 ---")
print(json.dumps(knowledge_base, ensure_ascii=False, indent=2))

# ============================================================
# 步骤5：Agent 问答
# ============================================================

@tool
def query_device_knowledge(device_name: str) -> str:
    """查询设备的知识信息：输入设备名称，返回该设备的故障现象和解决方案。
    当用户询问某个具体设备的故障或解决方案时，必须调用此工具查询。"""
    if device_name in knowledge_base:
        item = knowledge_base[device_name]
        return (
            f"设备【{device_name}】(类型: {item.get('type', 'Device')}) "
            f"故障：{item.get('fault', '未知')}。"
            f"解决方案：{item.get('solution', '未知')}。"
        )
    else:
        return f"未找到设备【{device_name}】的信息。"

llm = ChatOpenAI(
    model="deepseek-chat",
    api_key="sk-9a62579377c844cf8c0ce9c342c5fffc",
    base_url="https://api.deepseek.com",
    temperature=0.0,
)

agent = create_react_agent(
    model=llm,
    tools=[query_device_knowledge],
    prompt=(
        "你是一个设备故障诊断助手。当用户问到某个具体设备的信息时，"
        "必须使用 query_device_knowledge 工具查询。"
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
    ("步骤4 知识库非空", len(knowledge_base) > 0),
    ("步骤4 服务器X 在知识库中", "服务器X" in knowledge_base),
    ("步骤4 服务器X 有 fault 字段", "fault" in knowledge_base.get("服务器X", {})),
    ("步骤4 服务器X 有 solution 字段", "solution" in knowledge_base.get("服务器X", {})),
    ("步骤5 Agent 返回了回答", len(final_answer) > 0),
]

all_ok = True
for desc, ok in checks:
    status = "[OK]" if ok else "[FAIL]"
    if not ok:
        all_ok = False
    print(f"  {status} {desc}")

print(f"\n{'全部步骤通过，流水线打通！' if all_ok else '存在失败步骤，需排查。'}")
