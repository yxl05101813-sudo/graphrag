"""
最简单的 Graph RAG 问答：LangExtract 抽取结果 → 文本上下文 → LangChain 问答
不使用图数据库，不做检索，直接用抽取的实体关系作为上下文。
"""
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

# ============================================================
# 步骤1：模拟 LangExtract 抽取结果（手工写入，模拟已完成的抽取）
# ============================================================

extractions = [
    {
        "设备名称": "服务器X",
        "故障现象": "CPU温度超过90度，服务器自动关机",
        "解决方案": "清理风扇灰尘并更换散热硅脂"
    },
    # 扩展测试时取消注释：
    # {
    #     "设备名称": "路由器Y",
    #     "故障现象": "网络频繁掉线，ping延迟超过500ms",
    #     "解决方案": "升级固件并重启设备"
    # },
]

# ============================================================
# 步骤2：将抽取结果格式化为文本上下文
# ============================================================

def format_context(records: list[dict]) -> str:
    lines = []
    for r in records:
        lines.append(
            f"设备【{r['设备名称']}】发生故障【{r['故障现象']}】，"
            f"解决方案是【{r['解决方案']}】。"
        )
    return "\n".join(lines)

context_text = format_context(extractions)
print("=" * 60)
print("上下文（来自 LangExtract 抽取结果）：")
print("=" * 60)
print(context_text)

# ============================================================
# 步骤3：用 LangChain 构建问答链
# ============================================================

llm = ChatOpenAI(
    model="deepseek-chat",
    api_key="sk-9a62579377c844cf8c0ce9c342c5fffc",
    base_url="https://api.deepseek.com",
    temperature=0.0,
)

prompt = ChatPromptTemplate.from_messages([
    ("system",
     "你是一个IT运维助手。请严格根据以下已知信息回答问题，不要编造任何信息。"
     "如果已知信息中没有答案，请直接说'已知信息中未提及'。\n\n"
     "=== 已知信息（来自运维知识库） ===\n"
     f"{context_text}"
    ),
    ("human", "{question}")
])

chain = prompt | llm | StrOutputParser()

# ============================================================
# 步骤4：测试问答
# ============================================================

questions = [
    "服务器X有什么故障？",
    "CPU温度过高怎么解决？",
]

print("\n" + "=" * 60)
print("问答测试")
print("=" * 60)

for q in questions:
    print(f"\n>>> 问题: {q}")
    answer = chain.invoke({"question": q})
    print(f">>> 回答: {answer}")

# ============================================================
# 步骤6：扩展测试（两条数据）
# ============================================================

print("\n" + "=" * 60)
print("扩展测试：两条抽取数据")
print("=" * 60)

extractions_v2 = [
    {
        "设备名称": "服务器X",
        "故障现象": "CPU温度超过90度，服务器自动关机",
        "解决方案": "清理风扇灰尘并更换散热硅脂"
    },
    {
        "设备名称": "路由器Y",
        "故障现象": "网络频繁掉线，ping延迟超过500ms",
        "解决方案": "升级固件并重启设备"
    },
]

context_v2 = format_context(extractions_v2)
print(f"上下文:\n{context_v2}\n")

prompt_v2 = ChatPromptTemplate.from_messages([
    ("system",
     "你是一个IT运维助手。请严格根据以下已知信息回答问题，不要编造任何信息。"
     "如果已知信息中没有答案，请直接说'已知信息中未提及'。\n\n"
     "=== 已知信息（来自运维知识库） ===\n"
     f"{context_v2}"
    ),
    ("human", "{question}")
])

chain_v2 = prompt_v2 | llm | StrOutputParser()

extended_q = "服务器X和路由器Y分别有什么问题？"
print(f">>> 问题: {extended_q}")
answer_v2 = chain_v2.invoke({"question": extended_q})
print(f">>> 回答: {answer_v2}")
