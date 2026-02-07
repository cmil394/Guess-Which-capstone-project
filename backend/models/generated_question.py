from dataclasses import dataclass, field
import uuid
from typing import Iterable

@dataclass
class GeneratedQuestion:
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    text: str = ""
    applies_to: list[str] = field(default_factory=list) # List of card names the question was applied to

    def get_id(self) -> str:
        return self.id

    # Setters/getters
    def set_id(self, value: str) -> None:
        if not value:
            raise ValueError("ID cannot be empty")
        self.id = value

    def get_text(self) -> str:
        return self.text

    def set_text(self, value: str) -> None:
        self.text = value or ""

    def get_applies_to(self) -> list[str]:
        # return a copy to avoid external accidental mutation
        return list(self.applies_to)

    def set_applies_to(self, items: Iterable[str] | None) -> None:
        self.applies_to = [str(x) for x in (items or [])]

    def add_applies_to(self, name: str) -> None:
        name = str(name)
        if name and name not in self.applies_to:
            self.applies_to.append(name)

    def remove_applies_to(self, name: str) -> bool:
        try:
            self.applies_to.remove(name)
            return True
        except ValueError:
            return False

    def clear_applies_to(self) -> None:
        self.applies_to.clear()

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "text": self.text,
            "applies_to": self.applies_to,
        }
    
    @classmethod
    def from_dict(cls, d: dict) -> "GeneratedQuestion":
        return cls(
            id=d.get("id", str(uuid.uuid4())),
            text=d.get("text", ""),
            applies_to=d.get("applies_to", []),
        )