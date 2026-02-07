import random
from typing import List, Optional, Iterator, Dict, Any
from enum import Enum
from pathlib import Path
import json
from dataclasses import dataclass, field
import uuid

from .card import Card

_DEFAULT_DECK_PATH = (Path(__file__).resolve().parent.parent / "data" / "default_deck.json")
_DEFAULT_DECK_ID = "default"
DEFAULT_CATEGORY_COLORS = {
    "Approach": "hsl(35 85% 55%)",
    "Method": "hsl(140 57% 47%)",
    "Paradigm": "hsl(210 80% 55%)"
}

@dataclass
class Deck:
    id: str = field(default_factory=lambda: str(uuid.uuid4()))
    name:  Optional[str] = None
    description: Optional[str] = None
    category: List[str] = field(default_factory=list)
    cards: Optional[List[Card]] = None
    owner_id: Optional[str] = None
    category_colors: Dict[str, str] = field(default_factory=dict)

    # --- Iterability ---
    def __iter__(self) -> Iterator[Card]:
        if self.cards is None:
            self.cards = Deck.get_default().cards
        return iter(self.cards)

    def __len__(self) -> int:
        return len(self.cards)

    def __getitem__(self, idx: int) -> Card:
        return (self.cards)[idx]

    #--- Normal Methods ---
    def get_card(self, card_id: str) -> Optional[Card]:
        if self.cards is None:
            self.cards = self.get_default().cards
        for card in self.cards:
            if card.get_id() == card_id:
                return card
        return None
    
    def get_cards(self) -> List[Card]:
        if self.cards is None:
            self.cards = self.get_default().cards
        return self.cards

    def select(self, num: int)->None:
        if self.cards is None:
            self.cards = self.get_default()
        # Select random sample of cards from deck
        sample_size = max(0, min(num, len(self.cards)))
        for card in random.sample(self.cards, k=sample_size):
            card.play_card()

    def generateFromJSON(self, path: str) ->None:
        # Loading JSON file       
        p = Path(path)
        if not p.exists():
            raise FileNotFoundError(f"Deck JSON not found: {path}")

        with p.open("r", encoding="utf-8") as f:
            payload = json.load(f)

        # Converting JSON file into Card objects
        raw_cards = payload.get("cards", payload) if isinstance(payload, dict) else payload
        self.cards = [
            Card(
                title=item.get("title", ""),
                description=item.get("description", ""),
                category=item.get("category", ""),
                tags=list(item.get("tags", [])),
                icon=item.get("icon", ""),
            )
            for item in raw_cards
        ]

    # --- Factory Method ---
    @classmethod
    def get_default(cls) -> "Deck":
        deck = cls(id = _DEFAULT_DECK_ID, name = "Default Deck", description = "Copy of Default Deck", category_colors=DEFAULT_CATEGORY_COLORS.copy(),)
        deck.generateFromJSON(_DEFAULT_DECK_PATH)
        return deck
    
    def dto(self)->dict:
        # Returning Deck data in a format compatible with the FrontEnd
        return {
            "id": self.id,
            "name": self.name or "Untitled Deck",
            "description": self.description or "",
        }

    @classmethod
    def from_dict(cls, d: Dict[str, Any]) -> Optional["Deck"]:
        if not isinstance(d, dict):
            return None
        
        category_colors = d.get("category_colors")
        if not isinstance(category_colors, dict):
            category_colors = {}
        
        return cls(
            id=d.get("id", str(uuid.uuid4())),
            name=d.get("name"),
            description=d.get("description"),
            cards=[c for c in (Card.from_dict(x) for x in (d.get("cards") or [])) if c],
            owner_id=d.get("owner_id"),
            category_colors=category_colors,
        )

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "cards": [c.to_dict() for c in (self.cards or [])],
            "owner_id": self.owner_id,
            "category_colors": self.category_colors,
        }