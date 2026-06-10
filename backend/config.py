import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))


def get(key: str, default: str = "") -> str:
    return os.getenv(key, default)


# LLM
DEEPSEEK_API_KEY = get("DEEPSEEK_API_KEY")
DEEPSEEK_BASE_URL = get("DEEPSEEK_BASE_URL")

# Neo4j
NEO4J_URI = get("NEO4J_URI")
NEO4J_USERNAME = get("NEO4J_USERNAME")
NEO4J_PASSWORD = get("NEO4J_PASSWORD")

# LangExtract
LANGExtract_PATH = get("LANGExtract_PATH")

# MinerU
MINERU_TOKEN = get("MINERU_TOKEN")
