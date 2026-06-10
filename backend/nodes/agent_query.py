"""
规范4：Agent 查询节点
输入：用户问题 (string)
输出：{success, data: {question, answer, tool_calls[], query_time_ms}}
基于全知识图谱的关键词搜索 + 邻居探索 + LLM 综合回答
"""
import time
import json

from langchain_openai import ChatOpenAI
from langchain_core.tools import tool
from langgraph.prebuilt import create_react_agent

from config import DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL
from nodes.graph_query import search as graph_search, node_detail as graph_node_detail

_agent = None


def _get_agent():
    global _agent
    if _agent is not None:
        return _agent

    @tool
    def search_graph(keyword: str) -> str:
        """在知识图谱中按关键词搜索节点。输入任意关键词，返回匹配的概念、问题或方案节点列表及其关联数量。
        这是探索知识库的入口，当用户提出任何问题时都应优先调用此工具查找相关内容。"""
        result = graph_search(keyword)
        if not result["success"]:
            return f"搜索失败: {result['error']['message']}"
        nodes = result["data"]["nodes"]
        if not nodes:
            return f"未找到与「{keyword}」相关的内容。"
        lines = [f"找到 {len(nodes)} 个相关节点:"]
        for n in nodes:
            lines.append(f"  - [{n['type']}] {n['name']} (关联数: {n['relations']})")
        return "\n".join(lines)

    @tool
    def get_node_detail(name: str) -> str:
        """获取指定节点的详细信息及其邻居节点。输入节点名称，返回该节点的属性、关联的概念/问题/方案。
        当 search_graph 找到感兴趣的节点后，用此工具深入了解其上下文。"""
        result = graph_node_detail(name)
        if not result["success"]:
            return f"未找到节点「{name}」: {result['error']['message']}"
        node = result["data"]["node"]
        neighbors = result["data"]["neighbors"]
        props = json.dumps(node["properties"], ensure_ascii=False) if node["properties"] else "无"
        lines = [
            f"节点: {node['name']} (类型: {node['type']})",
            f"属性: {props}",
        ]
        if neighbors:
            lines.append(f"关联节点 ({len(neighbors)} 个):")
            for nb in neighbors:
                direction = "→" if nb["direction"] == "out" else "←"
                lines.append(f"  {direction} [{nb['type']}] {nb['name']} ({nb['relation']})")
        else:
            lines.append("无关联节点")
        return "\n".join(lines)

    llm = ChatOpenAI(
        model="deepseek-chat",
        api_key=DEEPSEEK_API_KEY,
        base_url=DEEPSEEK_BASE_URL,
        temperature=0.0,
    )

    _agent = create_react_agent(
        model=llm,
        tools=[search_graph, get_node_detail],
        prompt=(
            "你是一个知识图谱问答助手。用户可以从上传的文档中构建知识图谱，你负责基于图谱回答问题。\n"
            "\n"
            "工作流程:\n"
            "1. 根据用户问题提取关键词，调用 search_graph 搜索相关节点\n"
            "2. 如果搜索结果中有感兴趣的节点，调用 get_node_detail 获取详细信息和关联节点\n"
            "3. 综合搜索和详情信息，用中文回答用户的问题\n"
            "\n"
            "重要规则:\n"
            "- 必须基于工具返回的图谱数据回答，不要编造信息\n"
            "- 如果搜索无结果，诚实告知并建议用户上传相关文档\n"
            "- 回答要简洁、准确，引用图谱中的具体信息\n"
            "- 节点类型: Device(概念/事物), Fault(问题/挑战), Solution(方案/方法)\n"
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
