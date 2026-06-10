"""
规范6：FastAPI 接口层
端口：8000 | 基础路径：/api/v1
"""
import os
import time
import tempfile
from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from nodes.mineru_parse import parse
from nodes.langextract_extract import extract
from nodes.neo4j_ingest import ingest, check_connection
from nodes.agent_query import query, check_llm
from nodes.graph_query import stats, search, node_detail, get_all, list_uploads, get_upload, delete_upload
from pipeline import run

app = FastAPI(title="Graph RAG API", version="1.0.0")

MAX_FILE_SIZE = 50 * 1024 * 1024  # 50MB


# ── Request Models ──────────────────────────────────────────

class ExtractRequest(BaseModel):
    text: str
    options: Optional[dict] = Field(default_factory=dict)


class IngestRequest(BaseModel):
    extractions: list
    document_id: str = ""
    file_name: str = ""


class QueryRequest(BaseModel):
    question: str
    options: Optional[dict] = Field(default_factory=dict)


# ── Error Helpers ───────────────────────────────────────────

def _error_response(code: str, message: str, step: str = "", status_code: int = 500):
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "error": {
                "code": code,
                "message": message,
                "step": step,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        },
    )


def _ok(data: dict) -> dict:
    return {"success": True, "data": data}


# ── Health check cache ──────────────────────────────────────

_health_cache = {"ts": 0.0, "neo4j": False, "llm": False}
_HEALTH_TTL = 30  # seconds


# ── Endpoints ────────────────────────────────────────────────

@app.get("/api/v1/health")
async def health():
    now = time.time()
    if now - _health_cache["ts"] < _HEALTH_TTL:
        neo4j_ok = _health_cache["neo4j"]
        llm_ok = _health_cache["llm"]
    else:
        neo4j_ok = check_connection()
        llm_ok = check_llm()
        _health_cache["ts"] = now
        _health_cache["neo4j"] = neo4j_ok
        _health_cache["llm"] = llm_ok

    all_ok = neo4j_ok and llm_ok

    return _ok({
        "status": "healthy" if all_ok else "degraded",
        "checks": {
            "neo4j": "connected" if neo4j_ok else "disconnected",
            "llm": "available" if llm_ok else "unavailable",
            "mineru": "available",
        },
        "version": "1.0.0",
    })


@app.post("/api/v1/parse")
async def api_parse(
    file: UploadFile = File(...),
    backend: str = Form(default="hybrid-auto-engine"),
    method: str = Form(default="auto"),
    lang: str = Form(default="ch"),
    make_mode: str = Form(default="mm_markdown"),
):
    if file.size and file.size > MAX_FILE_SIZE:
        return _error_response("FILE_TOO_LARGE", f"文件超过 {MAX_FILE_SIZE // 1024 // 1024}MB 限制", "parse", 413)

    suffix = os.path.splitext(file.filename or "")[1].lower()
    allowed = {".pdf", ".docx", ".pptx", ".xlsx", ".txt",
               ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"}
    if suffix not in allowed:
        return _error_response("FILE_NOT_SUPPORTED", f"不支持的文件格式: {suffix}", "parse", 400)

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        content = await file.read()
        tmp.write(content)
        tmp_path = tmp.name

    result = parse(tmp_path, backend=backend, method=method, lang=lang, make_mode=make_mode)

    try:
        os.unlink(tmp_path)
    except OSError:
        pass

    if not result["success"]:
        err = result["error"]
        return _error_response(err["code"], err["message"], "parse")

    return _ok(result["data"])


@app.post("/api/v1/extract")
async def api_extract(body: ExtractRequest):
    opts = body.options or {}
    result = extract(body.text, **opts)
    if not result["success"]:
        err = result["error"]
        status = 422 if err["code"] == "EXTRACT_EMPTY" else 500
        return _error_response(err["code"], err["message"], "extract", status)
    return _ok(result["data"])


@app.post("/api/v1/ingest")
async def api_ingest(body: IngestRequest):
    if not body.extractions:
        return _error_response("VALIDATION_ERROR", "extractions 数组为空", "ingest", 422)
    result = ingest(body.extractions, body.document_id, body.file_name)
    if not result["success"]:
        err = result["error"]
        return _error_response(err["code"], err["message"], "ingest")
    return _ok(result["data"])


@app.post("/api/v1/query")
async def api_query(body: QueryRequest):
    if not body.question.strip():
        return _error_response("VALIDATION_ERROR", "问题不能为空", "query", 422)
    opts = body.options or {}
    result = query(body.question, **opts)
    if not result["success"]:
        err = result["error"]
        return _error_response(err["code"], err["message"], "query")
    return _ok(result["data"])


@app.post("/api/v1/pipeline")
async def api_pipeline(
    file: UploadFile = File(...),
    question: str = Form(...),
    method: str = Form(default="auto"),
):
    if not question.strip():
        return _error_response("VALIDATION_ERROR", "问题不能为空", "pipeline", 422)

    if file.size and file.size > MAX_FILE_SIZE:
        return _error_response("FILE_TOO_LARGE", f"文件超过 {MAX_FILE_SIZE // 1024 // 1024}MB 限制", "pipeline", 413)

    suffix = os.path.splitext(file.filename or "")[1].lower()
    allowed = {".pdf", ".docx", ".pptx", ".xlsx", ".txt",
               ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"}
    if suffix not in allowed:
        return _error_response("FILE_NOT_SUPPORTED", f"不支持的文件格式: {suffix}", "pipeline", 400)

    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        content = await file.read()
        tmp.write(content)
        tmp_path = tmp.name

    result = run(tmp_path, question, method=method)

    try:
        os.unlink(tmp_path)
    except OSError:
        pass

    return result


# ── Graph Endpoints ────────────────────────────────────────

@app.get("/api/v1/graph/all")
async def api_graph_all():
    result = get_all()
    if not result["success"]:
        err = result["error"]
        return _error_response(err["code"], err["message"], "graph")
    return _ok(result["data"])


@app.get("/api/v1/graph/stats")
async def api_graph_stats():
    result = stats()
    if not result["success"]:
        err = result["error"]
        return _error_response(err["code"], err["message"], "graph")
    return _ok(result["data"])


@app.get("/api/v1/graph/search")
async def api_graph_search(q: str = ""):
    if not q.strip():
        return _error_response("VALIDATION_ERROR", "搜索关键词不能为空", "graph", 422)
    result = search(q)
    if not result["success"]:
        err = result["error"]
        return _error_response(err["code"], err["message"], "graph")
    return _ok(result["data"])


@app.get("/api/v1/graph/node")
async def api_graph_node(name: str = ""):
    if not name.strip():
        return _error_response("VALIDATION_ERROR", "节点名称不能为空", "graph", 422)
    result = node_detail(name)
    if not result["success"]:
        err = result["error"]
        status = 404 if err["code"] == "NOT_FOUND" else 500
        return _error_response(err["code"], err["message"], "graph", status)
    return _ok(result["data"])


# ── Upload History Endpoints ─────────────────────────────────

@app.get("/api/v1/uploads")
async def api_list_uploads():
    result = list_uploads()
    if not result["success"]:
        err = result["error"]
        return _error_response(err["code"], err["message"], "uploads")
    return _ok(result["data"])


@app.get("/api/v1/uploads/{doc_id}")
async def api_get_upload(doc_id: str):
    result = get_upload(doc_id)
    if not result["success"]:
        err = result["error"]
        status = 404 if err["code"] == "NOT_FOUND" else 500
        return _error_response(err["code"], err["message"], "uploads", status)
    return _ok(result["data"])


@app.delete("/api/v1/uploads/{doc_id}")
async def api_delete_upload(doc_id: str):
    result = delete_upload(doc_id)
    if not result["success"]:
        err = result["error"]
        status = 404 if err["code"] == "NOT_FOUND" else 500
        return _error_response(err["code"], err["message"], "uploads", status)
    return _ok(result["data"])
