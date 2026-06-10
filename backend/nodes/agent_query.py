"""
规范4：Agent 查询节点
输入：用户问题 (string)
输出：{success, data: {question, answer, tool_calls[], query_time_ms}}
"""
import time

from neo4j import GraphDatabase
from langchain_openai import ChatOpenAI
from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from backend.config import NEO4J_URI, NEO4J_USERNAME, NEO4J_PASSWORD
from backend.config import DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL

_agent = None


def _get_agent():
    global _agent
    if _agent is not None:
        return _agent

    driver = GraphDatabase.driver(NEO4J_URI, auth=(NEO4J_USERNAME, NEO4J_PASSWORD))

    @tool
    def query_device(device_name: str) -> str:
        """查询设备的知识信息：输入设备名称，从图数据库查询该设备的故障现象和解决方案。
        当用户询问某个具体设备的故障或解决方案时，必须调用此工具查询。"""
        with driver.session() as s:
            result = s.run(
                """
                MATCH (d:Device {name: $name})-[:HAS_FAULT]->(f:Fault)-[:SOLVED_BY]->(s:Solution)
                RETURN d.name AS device, f.description AS fault, s.action AS solution,
                       f.cause AS cause, s.result AS result
                """,
                name=device_name,
            )
            records = list(result)
            if not records:
                return f"未找到设备【{device_name}】的信息。"

            parts = []
            for r in records:
                info = f"设备【{r['device']}】故障：{r['fault']}。解决方案：{r['solution']}。"
                if r.get("cause"):
                    info += f"原因：{r['cause']}。"
                if r.get("result"):
                    info += f"结果：{r['result']}。"
                parts.append(info)
            return "\n".join(parts)

    llm = ChatOpenAI(
        model="deepseek-chat",
        api_key=DEEPSEEK_API_KEY,
        base_url=DEEPSEEK_BASE_URL,
        temperature=0.0,
    )

    _agent = create_react_agent(
        model=llm,
        tools=[query_device],
        prompt=(
            "你是一个设备故障诊断助手。当用户问到某个具体设备的信息时，"
            "必须使用 query_device 工具查询图数据库。"
            "严格根据工具返回的信息回答，不要自行编造。"
        ),
    )
    return _agent


def query(question: str, **options) -> dict:
    if not question or not question.strip():
        return _error("问题不能为空", "VALIDATION_ERROR")

    start = time.time()
    try:
        agent = _get_agent()
        result = agent.invoke({"messages": [{"role": "user", "content": question}]})
    except Exception as e:
        return _error(f"Agent 问答失败: {e}", "QUERY_FAILED")

    answer = ""
    tool_calls = []

    for msg in result["messages"]:
        role = getattr(msg, "type", "?")
        if role == "ai":
            if hasattr(msg, "tool_calls") and msg.tool_calls:
                for tc in msg.tool_calls:
                    tool_calls.append({
                        "tool": tc["name"],
                        "args": tc["args"],
                        "result": "",
                    })
            elif msg.content:
                answer = msg.content
        elif role == "tool":
            # 将 tool 返回结果关联到最近的 tool_call
            tool_output = getattr(msg, "content", "")
            tool_name = getattr(msg, "name", "")
            for tc in tool_calls:
                if tc["tool"] == tool_name and not tc["result"]:
                    tc["result"] = tool_output
                    break

    if not answer:
        return _error("Agent 未生成回答", "QUERY_FAILED")

    elapsed_ms = int((time.time() - start) * 1000)
    return {
        "success": True,
        "data": {
            "question": question,
            "answer": answer,
            "tool_calls": tool_calls,
            "query_time_ms": elapsed_ms,
        },
    }


def check_llm() -> bool:
    try:
        llm = ChatOpenAI(
            model="deepseek-chat",
            api_key=DEEPSEEK_API_KEY,
            base_url=DEEPSEEK_BASE_URL,
            temperature=0.0,
        )
        llm.invoke("ping")
        return True
    except Exception:
        return False


def _error(message: str, code: str) -> dict:
    return {"success": False, "error": {"code": code, "message": message}}
