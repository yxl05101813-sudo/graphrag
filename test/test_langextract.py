"""
LangExtract 实验：从IT运维日志中抽取实体和关系

本体定义：
  - 实体类型: Device(设备), Fault(故障), Solution(解决方案)
  - 关系类型: has_fault(设备→故障), solved_by(故障→解决方案)
"""
import os
import sys

sys.path.insert(0, r"C:\Users\Lenovo\Desktop\💻 项目\langextract-main")

import langextract as lx
from langextract.data import ExampleData, Extraction
from langextract.factory import ModelConfig

# ============================================================
# 1. 定义本体和少样本示例
# ============================================================

examples = [
    ExampleData(
        text=(
            "设备名称：服务器B\n"
            "故障现象：内存使用率达到98%，服务响应超时\n"
            "解决方案：增加内存至64GB后使用率降至40%，服务恢复正常"
        ),
        extractions=[
            # 实体
            Extraction(
                extraction_class="Device",
                extraction_text="服务器B",
                attributes={"name": "服务器B"}
            ),
            Extraction(
                extraction_class="Fault",
                extraction_text="内存使用率达到98%，服务响应超时",
                attributes={
                    "device": "服务器B",
                    "cause": "内存不足",
                }
            ),
            Extraction(
                extraction_class="Solution",
                extraction_text="增加内存至64GB",
                attributes={
                    "action": "扩容内存",
                    "result": "使用率降至40%",
                }
            ),
            # 关系: has_fault
            Extraction(
                extraction_class="has_fault",
                extraction_text="服务器B",
                attributes={
                    "from": "服务器B",
                    "to": "内存使用率达到98%，服务响应超时",
                }
            ),
            # 关系: solved_by
            Extraction(
                extraction_class="solved_by",
                extraction_text="内存使用率达到98%，服务响应超时",
                attributes={
                    "from": "内存使用率达到98%，服务响应超时",
                    "to": "增加内存至64GB",
                }
            ),
        ]
    ),
]

# ============================================================
# 2. 测试文本
# ============================================================

test_text = (
    "设备名称：服务器A\n"
    "故障现象：CPU温度持续超过85°C，系统频繁重启\n"
    "解决方案：更换散热风扇后温度降至45°C，重启问题解决"
)

# ============================================================
# 3. 调用 LangExtract
# ============================================================

print("=" * 60)
print("LangExtract 实体关系抽取实验")
print("=" * 60)
print(f"\n测试文本:\n{test_text}\n")
print("模型: deepseek-chat (via OpenAI compatible API) | 提取中...\n")

config = ModelConfig(
    model_id="deepseek-chat",
    provider="openai",  # 强制使用 OpenAI provider
    provider_kwargs={
        "api_key": "sk-9a62579377c844cf8c0ce9c342c5fffc",
        "base_url": "https://api.deepseek.com",
    },
)

result = lx.extract(
    text_or_documents=test_text,
    prompt_description=(
        "从IT运维日志中提取实体和关系。"
        "实体类型: Device(设备名称), Fault(故障现象), Solution(解决方案)。"
        "关系类型: has_fault(设备→故障), solved_by(故障→解决方案)。"
        "对于关系，extraction_text 为关系中主体(head)实体的原文，"
        "attributes 中用 from/to 字段指向关联实体。"
    ),
    examples=examples,
    config=config,
    max_char_buffer=2000,
    temperature=0.0,
    use_schema_constraints=False,  # DeepSeek 不支持 OpenAI strict structured outputs
    show_progress=True,
)

# ============================================================
# 4. 输出结果
# ============================================================

print("\n" + "=" * 60)
print("抽取结果")
print("=" * 60)

if result.extractions:
    for i, ext in enumerate(result.extractions, 1):
        print(f"\n--- 提取项 #{i} ---")
        print(f"  类别 (class):  {ext.extraction_class}")
        print(f"  文本 (text):   {ext.extraction_text}")
        if ext.attributes:
            print(f"  属性 (attrs):")
            for k, v in ext.attributes.items():
                print(f"    - {k}: {v}")
        if ext.char_interval:
            print(f"  字符位置:      [{ext.char_interval.start_pos}, {ext.char_interval.end_pos}]")
        print(f"  对齐状态:      {ext.alignment_status}")
else:
    print("\n⚠️  未抽取出任何结果！")

# ============================================================
# 5. 验证
# ============================================================

print("\n" + "=" * 60)
print("验证检查")
print("=" * 60)

ex_classes = {ext.extraction_class for ext in (result.extractions or [])}

checks = [
    ("Device 实体", "Device" in ex_classes),
    ("Fault 实体", "Fault" in ex_classes),
    ("Solution 实体", "Solution" in ex_classes),
    ("has_fault 关系", "has_fault" in ex_classes),
    ("solved_by 关系", "solved_by" in ex_classes),
]

for desc, ok in checks:
    print(f"  {'[OK]' if ok else '[MISS]'} {desc}")

# 检查关键文本
for ext in (result.extractions or []):
    if ext.extraction_class == "Device" and "服务器A" in ext.extraction_text:
        print(f"\n  [OK] Device 正确: '{ext.extraction_text}'")
    if ext.extraction_class == "Fault" and "CPU" in ext.extraction_text:
        print(f"  [OK] Fault 包含CPU关键词: '{ext.extraction_text}'")
    if ext.extraction_class == "Solution" and "散热" in ext.extraction_text:
        print(f"  [OK] Solution 正确: '{ext.extraction_text}'")

print(f"\n总提取项数: {len(result.extractions or [])}")

# ============================================================
# 6. 保存为 JSONL
# ============================================================
output_path = r"C:\Users\Lenovo\Desktop\rag\test\test_langextract_output.jsonl"
lx.io.save_annotated_documents([result], output_path)
print(f"结果已保存至: {output_path}")
print("=" * 60)
