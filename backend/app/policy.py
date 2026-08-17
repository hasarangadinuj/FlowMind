from functools import lru_cache
from pathlib import Path
from typing import Dict, List
import yaml
from pydantic import BaseModel

POLICY_PATH = Path(__file__).resolve().parent.parent / "policy" / "policy.yaml"


class CategoryPolicy(BaseModel):
    auto_approve_limit_lkr: float
    auto_approve_risk: List[str]


class Policy(BaseModel):
    version: str
    min_confidence: float
    categories: Dict[str, CategoryPolicy]


def load_policy(path: Path = POLICY_PATH) -> Policy:
    return Policy.model_validate(yaml.safe_load(path.read_text()))


@lru_cache(maxsize=1)
def get_policy() -> Policy:
    return load_policy()
