"""
规范1：MinerU 解析节点
输入：文件路径 (PDF/DOCX/图片/TXT)
输出：{success, data: {file_name, markdown_text, page_count, parse_time_ms}}
解析策略：flash-extract → chunked flash → extract（逐级降级）
"""
import time
import subprocess
import os
from pathlib import Path

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".xlsx", ".txt",
                        ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"}

FLASH_PAGE_LIMIT = 20


def _run_cmd(args: list, timeout: int = 300) -> subprocess.CompletedProcess:
    return subprocess.run(args, check=True, capture_output=True, timeout=timeout)


def _run_flash(file_path: Path, pages: str = "") -> subprocess.CompletedProcess:
    cmd = ["mineru-open-api", "flash-extract", str(file_path)]
    if pages:
        cmd += ["--pages", pages]
    return _run_cmd(cmd, timeout=120)


def _run_extract(file_path: Path) -> subprocess.CompletedProcess:
    return _run_cmd(["mineru-open-api", "extract", str(file_path)], timeout=300)


def _build_result(file_name: str, markdown_text: str, start_time: float) -> dict:
    page_count = max(1, markdown_text.count('\n---\n') + 1)
    elapsed_ms = int((time.time() - start_time) * 1000)
    return {
        "success": True,
        "data": {
            "file_name": file_name,
            "markdown_text": markdown_text,
            "page_count": page_count,
            "parse_time_ms": elapsed_ms,
        },
    }


def _parse_chunked(file_path: Path, file_name: str, start_time: float) -> dict:
    """超 20 页文档自动分片"""
    all_markdown = []
    page_start = 1
    while True:
        page_end = page_start + FLASH_PAGE_LIMIT - 1
        pages = f"{page_start}-{page_end}"
        try:
            result = _run_flash(file_path, pages)
            md = result.stdout.decode('utf-8').strip()
            if md:
                all_markdown.append(md)
            else:
                break
        except subprocess.CalledProcessError:
            if page_start == 1:
                raise  # First chunk failed → let caller try extract fallback
            break
        except subprocess.TimeoutExpired:
            if page_start == 1:
                raise
            break
        page_start = page_end + 1

    if not all_markdown:
        return _error("MinerU 分片解析返回空结果", "PARSE_FAILED")

    return _build_result(file_name, '\n\n'.join(all_markdown), start_time)


def parse(file_path: str, **options) -> dict:
    start = time.time()
    file_path = Path(file_path)
    if not file_path.exists():
        return _error(f"文件不存在: {file_path}", "PARSE_FAILED")

    ext = file_path.suffix.lower()
    file_name = file_path.name

    if ext not in SUPPORTED_EXTENSIONS:
        return _error(f"不支持的文件格式: {ext}", "FILE_NOT_SUPPORTED")

    if ext == ".txt":
        markdown_text = file_path.read_text(encoding="utf-8")
        return _build_result(file_name, markdown_text, start)

    # 策略 1: flash-extract (快速，≤20页)
    try:
        result = _run_flash(file_path)
        md = result.stdout.decode('utf-8').strip()
        if md:
            return _build_result(file_name, md, start)
    except FileNotFoundError:
        return _error("mineru-open-api 未安装，请先安装: pip install mineru-open-api", "PARSE_FAILED")
    except subprocess.CalledProcessError as e:
        err = e.stderr.decode('utf-8', errors='replace') if e.stderr else str(e)
        # 超 20 页 → 策略 2: 分片 flash-extract
        if "exceeds" in err and ("page" in err or "flash" in err):
            try:
                return _parse_chunked(file_path, file_name, start)
            except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
                pass  # → 策略 3: extract
        elif "-60010" not in err and "-30003" not in err:
            return _error(f"MinerU 解析失败: {err}", "PARSE_FAILED")
        # Non-page-limit errors → fall through to extract fallback
    except subprocess.TimeoutExpired:
        pass  # → 策略 3

    # 策略 3: extract 模式 (慢，但页数上限更高，容错更好)
    try:
        result = _run_extract(file_path)
        md = result.stdout.decode('utf-8').strip()
        if md:
            return _build_result(file_name, md, start)
    except subprocess.CalledProcessError as e:
        err = e.stderr.decode('utf-8', errors='replace') if e.stderr else str(e)
        return _error(f"MinerU extract 解析失败: {err}", "PARSE_FAILED")
    except subprocess.TimeoutExpired:
        return _error("MinerU extract 解析超时（超过300秒）", "PARSE_FAILED")

    return _error("MinerU 返回空结果", "PARSE_FAILED")


def _error(message: str, code: str) -> dict:
    return {"success": False, "error": {"code": code, "message": message}}
