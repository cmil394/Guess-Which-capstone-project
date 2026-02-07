import React, { useRef, useState } from "react";
import type { UICard, IconManifest } from "../../../pages/AdvancedDash/AdvDeckEditor";

import { IconPicker } from "./IconPickerModal";
import { CategoryManagerModal } from "./CategoryManagerModal";
import { DeckEditor } from "./DeckInfoModal";
import { AddCardModal } from "./AddCardModal";
import { EditCardModal } from "./EditCardModal";
import { CardPreviewModal } from "./CardPreviewModal";
import { ColorPickerModal

 } from "./ColourPickerModal";
/* ---------- Shared types from parent ---------- */
type Common = {
  toSrc: (p?: string) => string;
  tintBg: (c?: string) => any; // unused in this file but kept for parity
  colorOf: (cat?: string) => string;
  withAlpha: (c: string, a?: number) => string;
  setHasChanges: (v: boolean) => void;
};

export type DeckEditorModalsProps = Common & {
  // toggles/targets
  isAddOpen: boolean; setIsAddOpen: (v: boolean) => void;
  isEditOpen: boolean; setIsEditOpen: (v: boolean) => void;
  isDeckEditOpen: boolean; setIsDeckEditOpen: (v: boolean) => void;
  isIconPickerOpen: boolean; setIsIconPickerOpen: (v: boolean) => void;
  isColorPickerOpen: boolean; setIsColorPickerOpen: (v: boolean) => void;
  isCatMgrOpen: boolean; setIsCatMgrOpen: (v: boolean) => void;
  previewIndex: number | null; setPreviewIndex: (v: number | null | ((p: number | null) => number | null)) => void;
  iconPickerTarget: "add" | "edit"; setIconPickerTarget: (v: "add" | "edit") => void;
  colorTarget: string | null; setColorTarget: (v: string | null) => void;

  // data
  deckId: string;
  cards: UICard[]; setCards: (u: UICard[] | ((p: UICard[]) => UICard[])) => void;
  deckMeta: { name: string; description: string };
  deckNameInput: string; setDeckNameInput: (v: string) => void;
  deckDescInput: string; setDeckDescInput: (v: string) => void;
  categories: string[]; setCategories: (u: string[] | ((p: string[]) => string[])) => void;
  categoryColors: Record<string, string>; setCategoryColors: (u: Record<string, string> | ((p: Record<string, string>) => Record<string, string>)) => void;

  iconManifest: IconManifest | null;
  customIcons: string[]; setCustomIcons: (u: string[] | ((p: string[]) => string[])) => void;

  // actions (server-aware)
  handleSaveDeckMeta: () => Promise<void> | void;
  handleAddCard: (payload: Omit<UICard, "id">) => Promise<void> | void;
  handleEditCard: (cardId: string, body: Partial<UICard>) => Promise<void> | void;
  handleDeleteCard: (cardId: string) => Promise<void> | void;
  removeCategory: (cat: string) => void;
};

/* ---------- Parent ---------- */
export function DeckEditorModals(p: DeckEditorModalsProps) {
  const {
    // toggles
    isAddOpen, setIsAddOpen,
    isEditOpen, setIsEditOpen,
    isDeckEditOpen, setIsDeckEditOpen,
    isIconPickerOpen, setIsIconPickerOpen,
    isColorPickerOpen, setIsColorPickerOpen,
    isCatMgrOpen, setIsCatMgrOpen,
    previewIndex, setPreviewIndex,
    iconPickerTarget, setIconPickerTarget,
    colorTarget, setColorTarget,
    // data
    deckId, cards, setCards, deckMeta,
    deckNameInput, setDeckNameInput,
    deckDescInput, setDeckDescInput,
    categories, setCategories,
    categoryColors, setCategoryColors,
    iconManifest, customIcons, setCustomIcons,
    // actions & utils
    handleSaveDeckMeta, handleAddCard, handleEditCard, handleDeleteCard, removeCategory,
    toSrc, tintBg, colorOf, withAlpha, setHasChanges,
  } = p;

  /* ----- Add state ----- */
  const addFirstRef = useRef<HTMLInputElement>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCat, setNewCat] = useState("");
  const [newIcon, setNewIcon] = useState("");

  /* ----- Edit state ----- */
  const editFirstRef = useRef<HTMLInputElement>(null);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCat, setEditCat] = useState("");
  const [editIcon, setEditIcon] = useState("");

  function openEdit(index: number) {
    const c = cards[index] as UICard;
    setEditIndex(index);
    setEditTitle(c.title ?? "");
    setEditDesc(c.description ?? "");
    setEditCat(c.category ?? "");
    setEditIcon(c.icon ?? "");
    setIsEditOpen(true);
  }

  return (
    <>
      {/* Deck Info */}
      <DeckEditor
        open={isDeckEditOpen}
        onClose={() => setIsDeckEditOpen(false)}
        deckNameInput={deckNameInput}
        setDeckNameInput={setDeckNameInput}
        deckDescInput={deckDescInput}
        setDeckDescInput={setDeckDescInput}
        handleSaveDeckMeta={handleSaveDeckMeta}
      />

      {/* Add */}
      <AddCardModal
        open={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        categories={categories}
        toSrc={toSrc}
        iconManifest={iconManifest}
        setIconPickerOpen={setIsIconPickerOpen}
        setIconPickerTarget={setIconPickerTarget}
        newTitle={newTitle} setNewTitle={setNewTitle}
        newDesc={newDesc} setNewDesc={setNewDesc}
        newCat={newCat} setNewCat={setNewCat}
        newIcon={newIcon} setNewIcon={setNewIcon}
        addFirstRef={addFirstRef}
        handleAddCard={handleAddCard}
      />

      {/* Edit */}
      <EditCardModal
        open={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        categories={categories}
        toSrc={toSrc}
        iconManifest={iconManifest}
        setIconPickerOpen={setIsIconPickerOpen}
        setIconPickerTarget={setIconPickerTarget}
        editTitle={editTitle} setEditTitle={setEditTitle}
        editDesc={editDesc} setEditDesc={setEditDesc}
        editCat={editCat} setEditCat={setEditCat}
        editIcon={editIcon} setEditIcon={setEditIcon}
        editFirstRef={editFirstRef}
        cards={cards}
        editIndex={editIndex}
        handleEditCard={handleEditCard}
      />

      {/* Preview */}
      <CardPreviewModal
        open={previewIndex != null}
        onClose={() => setPreviewIndex(null)}
        previewIndex={previewIndex}
        setPreviewIndex={setPreviewIndex}
        cards={cards}
        colorOf={colorOf}
        withAlpha={withAlpha}
        toSrc={toSrc}
        onEdit={(i) => { openEdit(i);  }}
        onDelete={async (id) => {
          await handleDeleteCard(id);   
          setPreviewIndex(null);
        }}
      />

      {/* Icon Picker */}
      <IconPicker
        open={isIconPickerOpen}
        onClose={() => setIsIconPickerOpen(false)}
        onPick={(path) => {
          if (iconPickerTarget === "add") setNewIcon(path);
          if (iconPickerTarget === "edit") setEditIcon(path);
          setIsIconPickerOpen(false);
        }}
        manifest={iconManifest}
        customIcons={customIcons}
        setCustomIcons={setCustomIcons}
        toSrc={toSrc}
      />

      {/* Category Manager */}
      <CategoryManagerModal
        open={isCatMgrOpen}
        onClose={() => setIsCatMgrOpen(false)}
        categories={categories}
        counts={new Map(
          Object.entries(
            cards.reduce<Record<string, number>>((acc, c) => {
              const k = c.category ?? "";
              acc[k] = (acc[k] ?? 0) + 1;
              return acc;
            }, {})
          )
        )}
        categoryColors={categoryColors}
        setCategories={setCategories}
        setCategoryColors={setCategoryColors}
        openColorFor={(cat) => { setColorTarget(cat); setIsColorPickerOpen(true); }}
        removeCategory={removeCategory}
        deckId={deckId}
      />

      {/* Color Picker */}
      <ColorPickerModal
        open={isColorPickerOpen}
        onClose={() => setIsColorPickerOpen(false)}
        colorTarget={colorTarget}
        currentColor={colorTarget ? categoryColors[colorTarget] : undefined}
        setCategoryColors={setCategoryColors}
        setHasChanges={setHasChanges}
        deckId={deckId}
      />
    </>
  );
}
