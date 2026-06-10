"""
第6步：LangChain Agent + 知识检索工具（最简 Graph RAG Agent）
Agent 可自主决定何时调用 query_device_knowledge 工具查询设备知识库。
"""
from langchain_openai import ChatOpenAI
from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

# ============================================================
# 步骤1：模拟知识图谱
# ============================================================

KNOWLEDGE_BASE = {
    "服务器X": {
        "type": "Device",
        "fault": "CPU温度超过90度",
        "solution": "清理灰尘更换硅脂"
    },
    "路由器Y": {
        "type": "Device",
        "fault": "网络频繁掉线",
        "solution": "升级固件重启设备"
    }
}

# ============================================================
# 步骤2：创建检索工具
# ============================================================

@tool
def query_device_knowledge(device_name: str) -> str:
    """查询设备的知识信息：输入设备名称，返回该设备的故障现象和解决方案。
    当用户询问某个具体设备的故障或解决方案时，必须调用此工具查询。"""
    if device_name in KNOWLEDGE_BASE:
        item = KNOWLEDGE_BASE[device_name]
        return (
            f"设备【{device_name}】(类型: {item['type']}) "
            f"故障：{item['fault']}。"
            f"解决方案：{item['solution']}。"
        )
    else:
        return f"未找到设备【{device_name}】的信息。"

# ============================================================
# 步骤3：创建 Agent
# ============================================================

SYSTEM_PROMPT = (
    "你是一个设备故障诊断助手。当用户问到某个具体设备的信息时，"
    "必须使用 query_device_knowledge 工具查询。"
    "当用户问的问题与设备故障无关时，直接用自己的知识回答，不需要调用工具。"
)

llm = ChatOpenAI(
    model="deepseek-chat",
    api_key="sk-9a62579377c844cf8c0ce9c342c5fffc",
    base_url="https://api.deepseek.com",
    temperature=0.0,
)

agent = create_react_agent(
    model=llm,
    tools=[query_device_knowledge],
    prompt=SYSTEM_PROMPT,
)

# ============================================================
# 步骤4：测试 Agent 问答
# ============================================================

test_questions = [
    "服务器X出了什么问题？",
    "路由器Y怎么解决？",
    "你好，今天天气怎么样？",
]

print("=" * 60)
print("Agent 知识检索问答测试")
print("=" * 60)

for q in test_questions:
    print(f"\n{'─' * 50}")
    print(f">>> 用户: {q}")
    print(f"{'─' * 50}")

    result = agent.invoke({"messages": [{"role": "user", "content": q}]})

    # 打印 Agent 的每一步思考/工具调用
    for msg in result["messages"]:
        role = getattr(msg, "type", "?")
        if role == "ai":
            if hasattr(msg, "tool_calls") and msg.tool_calls:
                for tc in msg.tool_calls:
                    print(f"  🔧 [Agent 调用工具] {tc['name']}({tc['args']})")
            elif msg.content:
                print(f"  🤖 [Agent 回答] {msg.content}")
        elif role == "tool":
            print(f"  📚 [工具返回] {msg.content}")
