from typing import Tuple, Dict, Any, List, Optional
from repo import Repo
from models import Deck, Card
from models.deck import DEFAULT_CATEGORY_COLORS
from flask import g

class DeckService:
    def __init__(self, repo: Repo):
        self.repo = repo

    # Decks
    def list(self) -> Tuple[List[Dict[str, Any]], int]:
        decks = []
        for d in self.repo.list_decks():
            deck_dict = d.to_dict()
            deck_dict["id"] = d.id 
            decks.append(deck_dict)
        return decks, 200

    def _check_owner(self, deck: Deck, user_id: str) -> Tuple[Optional[Dict[str, Any]], int]:
        if deck.owner_id != user_id:
            return {"error": "Forbidden: only the owner can modify this deck"}, 403
        return None, 200

    def get(self, deck_id: str) -> Tuple[Dict[str, Any], int]:
        if deck_id == "default":
            deck = Deck.get_default()
            return deck.to_dict(), 200
        d = self.repo.get_deck(deck_id)
        if d is None:
            return {"error": "Deck not found"}, 404
        if d.cards is None:
            d.cards = []
        return d.to_dict(), 200

    def create(self, data: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
        deck = Deck.from_dict(data)
        if deck is None:
            return {"error": "Invalid deck data"}, 400
        
        if deck.cards is None:
            deck.cards = []

        if not deck.category_colors:
            deck.category_colors = DEFAULT_CATEGORY_COLORS.copy()

        deck.owner_id = g.user["uid"]
        saved_deck = self.repo.save_deck(deck)
        user = self.repo.get_user(deck.owner_id)
        if user:
            user.deck_ids.append(saved_deck.id)
            self.repo.update_user(user)
        result = saved_deck.to_dict()
        result["id"] = saved_deck.id
        return result, 201

    def delete(self, deck_id: str, user_id: str) -> Tuple[Dict[str, Any], int]:
        if deck_id == "default":
            return {"error": "Cannot delete default deck"}, 400
        
        d = self.repo.get_deck(deck_id)
        if d is None:
            return {"error": "Deck not found"}, 404
        
        err, status = self._check_owner(d, user_id)
        if err: return err, status
        
        self.repo.delete_deck(deck_id)
        user = self.repo.get_user(user_id)
        if user and deck_id in user.deck_ids:
            user.deck_ids.remove(deck_id)
            self.repo.update_user(user)
        return {}, 204

    # Cards
    def list_cards(self, deck_id: str) -> Tuple[List[Dict[str, Any]], int]:
        if deck_id == "default":
            deck = Deck.get_default()
            return [c.to_dict() for c in deck.cards], 200

        d = self.repo.get_deck(deck_id)
        if d is None:
            return [], 404
        return [c.to_dict() for c in (d.cards or [])], 200

    def get_card(self, deck_id: str, card_id: str) -> Tuple[Dict[str, Any], int]:
        d = self.repo.get_deck(deck_id)
        if d is None:
            return {"error": "Deck not found"}, 404
        if d.cards is None:
            d.cards = [] 
        card = next((c for c in (d.cards or []) if c.id == card_id), None)
        if not card:
            return {"error": "Card not found"}, 404
        return card.to_dict(), 200

    def add_card(self, deck_id: str, data: Dict[str, Any], user_id: str) -> Tuple[Dict[str, Any], int]:
        d = self.repo.get_deck(deck_id)
        if d is None:
            return {"error": "Deck not found"}, 404

        err, status = self._check_owner(d, user_id)
        if err: return err, status

        if 'icon' in data:
            icon_preview = data['icon'][:50] if data['icon'] else None

        card = Card.from_dict(data or {})
        d.cards = (d.cards or []) + [card]
        self.repo.update_deck(d)
        
        result = card.to_dict()
        return result, 201

    def remove_card(self, deck_id: str, card_id: str, user_id: str) -> Tuple[Dict[str, Any], int]:
        d = self.repo.get_deck(deck_id)
        if not d:
            return {"error": "Deck not found"}, 404
        err, status = self._check_owner(d, user_id)
        if err: return err, status
        d.cards = [c for c in (d.cards or []) if c.id != card_id]
        self.repo.update_deck(d)
        return {}, 204

    def remove_all_cards(self, deck_id: str, user_id: str) -> Tuple[Dict[str, Any], int]:
        d = self.repo.get_deck(deck_id)
        if not d:
            return {"error": "Deck not found"}, 404
        err, status = self._check_owner(d, user_id)
        if err: return err, status
        d.cards = []
        self.repo.update_deck(d)
        return {}, 204

    def edit_card(self, deck_id: str, card_id: str, data: Dict[str, Any], user_id: str) -> Tuple[Dict[str, Any], int]:
        d = self.repo.get_deck(deck_id)
        if not d:
            return {"error": "Deck not found"}, 404
        
        err, status = self._check_owner(d, user_id)
        if err: return err, status

        card = next((c for c in (d.cards or []) if c.id == card_id), None)
        if not card:
            return {"error": "Card not found"}, 404
        for k in ["title", "description", "category", "tags", "icon"]:
            if k in (data or {}):
                setattr(card, k, data[k])

        self.repo.update_deck(d)
        return card.to_dict(), 200

    def update(self, deck_id: str, data: Dict[str, Any], user_id: str) -> Tuple[Dict[str, Any], int]:
        if deck_id == "default":
            return {"error": "Cannot edit the default deck"}, 400
        d = self.repo.get_deck(deck_id)
        if d is None:
            return {"error": "Deck not found"}, 404
        err, status = self._check_owner(d, user_id)
        if err: return err, status
        
        if "name" in data:
            d.name = data["name"]
        if "description" in data:
            d.description = data["description"]

        if "category" in data:
            d.category = data["category"]

        if "category_colors" in data:
            d.category_colors = data["category_colors"]
            
        self.repo.update_deck(d)
        return d.to_dict(), 200

    def list_mine(self) -> Tuple[List[Dict[str, Any]], int]:
        user_id = g.user.get("uid")
        if not user_id:
            return {"error": "Unauthorized"}, 401

        user = self.repo.get_user(user_id)
        if not user:
            return {"error": "User not found"}, 404

        decks = self.repo.get_decks_bulk(user.deck_ids)

        # Always include default deck
        default_deck = Deck.get_default()
        decks.append(default_deck)

        return [d.dto() for d in decks], 200
    
    def bulk_add_cards(self, deck_id: str, cards: List[Dict], user_id: str) -> Tuple[Dict[str, Any], int]:
        deck = self.repo.get_deck(deck_id)
        if deck is None: 
            return {"error": "Deck not found"}, 404
        if deck.cards is None:
            deck.cards = []
            
        err, status = self._check_owner(deck, user_id)
        if err: return err, status
        
        new_cards = [Card.from_dict(c) for c in cards]
        deck.cards = (deck.cards or []) + new_cards
        self.repo.update_deck(deck)
        return {"added": [c.to_dict() for c in new_cards], "count": len(new_cards)}, 201
    
    def attach_to_classroom(self, classroom_id: str, deck_id: str) -> Tuple[Dict[str, Any], int]:
        classroom = self.repo.get_classroom(classroom_id)
        deck = self.repo.get_deck(deck_id)

        if not classroom:
            return {"error": "Classroom not found"}, 404
        if not deck:
            return {"error": "Deck not found"}, 404

        if deck_id in classroom.decks:
            return {"message": "Deck already attached to classroom"}, 200

        classroom.decks = list(set(classroom.decks or []) | {deck_id})
        self.repo.update_classroom(classroom)
        self.repo.save_classroom(classroom)
        return {"message": f"Deck '{deck.name}' attached to classroom '{classroom.name}'"}, 200

    def list_classroom_decks(self, classroom_id: str) -> Tuple[list, int]:
        classroom = self.repo.get_classroom(classroom_id)
        if not classroom:
            return {"error": "Classroom not found"}, 404

        decks = []
        for deck_id in classroom.decks:
            deck = self.repo.get_deck(deck_id)
            if deck:
                decks.append(deck.dto())
        return decks, 200