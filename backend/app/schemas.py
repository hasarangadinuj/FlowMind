from enum import Enum
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field


class Category(str, Enum):
    HARDWARE = "hardware"
    SOFTWARE = "software"
    TRAVEL = "travel"
    TRAINING = "training"
    FACILITIES = "facilities"
    OTHER = "other"


class Risk(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class Extraction(BaseModel):
    """What the LLM is allowed to tell us. Note what is absent:
    there is no `approved`, no `decision`, no `outcome` field.
    Extra keys are ignored, so the model cannot smuggle one in."""

    model_config = ConfigDict(extra="ignore")

    category: Category = Category.OTHER
    item: Optional[str] = None
    amount_lkr: Optional[float] = None
    purpose: Optional[str] = None
    risk: Risk = Risk.MEDIUM
    missing_fields: List[str] = Field(default_factory=list)
    confidence: float = 0.0
    # Set by our code, never by the model:
    extraction_ok: bool = True


class Outcome(str, Enum):
    AUTO_APPROVED = "AUTO_APPROVED"
    NEEDS_REVIEW = "NEEDS_REVIEW"
    NEEDS_INFO = "NEEDS_INFO"
    APPROVED = "APPROVED"        # human said yes
    REJECTED = "REJECTED"        # human said no


class Decision(BaseModel):
    outcome: Outcome
    rule_id: str
    reason: str
    policy_version: str
