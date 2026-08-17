from typing import Protocol
from ..schemas import Extraction


class Extractor(Protocol):
    def extract(self, raw_text: str) -> Extraction: ...
