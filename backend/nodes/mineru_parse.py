"""
规范1：MinerU 解析节点
输入：文件路径 (PDF/DOCX/图片/TXT)
输出：{success, data: {file_name, markdown_text, page_count, parse_time_ms}}
"""
import time
import subprocess
import tempfile
import os
from pathlib import Path


def parse(file_path: str, **options) -> dict:
    start = time.time()
    file_path = Path(file_path)
    if not file_path.exists():
        return _error(f"文件不存在: {file_path}", "PARSE_FAILED")

    ext = file_path.suffix.lower()
    file_name = file_path.name

    if ext == ".txt":
        # TXT 文件直接读取（模拟 MinerU）
        markdown_text = file_path.read_text(encoding="utf-8")
        page_count = 1
    elif ext in (".pdf", ".docx", ".pptx", ".xlsx", ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"):
        backend = options.get("backend", "hybrid-auto-engine")
        method = options.get("method", "auto")
        lang = options.get("lang", "ch")
        make_mode = options.get("make_mode", "mm_markdown")

        with tempfile.TemporaryDirectory() as tmpdir:
            output_dir = os.path.join(tmpdir, "output")
            cmd = [
                "mineru", "-p", str(file_path), "-o", output_dir,
                "-b", backend, "-m", method, "-l", lang,
            ]
            try:
                subprocess.run(cmd, check=True, capture_output=True, text=True, timeout=300)
            except FileNotFoundError:
                return _error("MinerU CLI 未安装或不在 PATH 中，请先安装: pip install mineru", "PARSE_FAILED")
            except subprocess.TimeoutExpired:
                return _error("MinerU 解析超时（超过300秒）", "PARSE_FAILED")
            except subprocess.CalledProcessError as e:
                return _error(f"MinerU 解析失败: {e.stderr}", "PARSE_FAILED")

            # 找到输出目录中的 .md 文件
            out_dir = None
            for entry in os.listdir(output_dir):
                entry_path = os.path.join(output_dir, entry)
                if os.path.isdir(entry_path):
                    out_dir = entry_path
                    break

            if out_dir is None:
                return _error("MinerU 未生成输出目录", "PARSE_FAILED")

            md_files = list(Path(out_dir).glob("*.md"))
            if not md_files:
                return _error("MinerU 未生成 Markdown 文件", "PARSE_FAILED")

            markdown_text = md_files[0].read_text(encoding="utf-8")
            page_count = _count_pages(make_mode, out_dir)
    else:
        return _error(f"不支持的文件格式: {ext}", "FILE_NOT_SUPPORTED")

    elapsed_ms = int((time.time() - start) * 1000)
    return {
        "success": True,
        "data": {
            "file_name": file_name,
            "markdown_text": markdown_text,
            "page_count": page_count,
            "parse_time_ms": elapsed_ms,
        },
    }


def _count_pages(make_mode: str, output_dir: str) -> int:
    """从 MinerU 输出估算页数"""
    import json
    # 尝试从 content_list_v2.json 获取
    for name in ["_content_list_v2.json", "_content_list.json"]:
        for f in Path(output_dir).glob(f"*{name}"):
            try:
                data = json.loads(f.read_text(encoding="utf-8"))
                pages = set(item.get("page_idx", 0) for item in data)
                return len(pages)
            except Exception:
                pass
    return 1


def _error(message: str, code: str) -> dict:
    return {"success": False, "error": {"code": code, "message": message}}
