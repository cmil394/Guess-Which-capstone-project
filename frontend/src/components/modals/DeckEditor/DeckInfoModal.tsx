import { Modal, BtnPrimary, BtnSecondary, InputField, UI } from "../QuickEdit/ModalUICmpnts";

export function DeckEditor({
  open,
  onClose,
  deckNameInput,
  setDeckNameInput,
  deckDescInput,
  setDeckDescInput,
  handleSaveDeckMeta,
}: {
  open: boolean;
  onClose: () => void;
  deckNameInput: string;
  setDeckNameInput: (v: string) => void;
  deckDescInput: string;
  setDeckDescInput: (v: string) => void;
  handleSaveDeckMeta: () => Promise<void> | void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Deck Info"
      size="sm"
      footer={
        <>
          <BtnSecondary onClick={onClose}>Cancel</BtnSecondary>
          <BtnPrimary
            onClick={handleSaveDeckMeta}
            disabled={!deckNameInput.trim()}
          >
            Save
          </BtnPrimary>
        </>
      }
    >
      <div className="space-y-4 text-sky-100">
        <InputField label="Name">
          <input
            value={deckNameInput}
            onChange={(e) => setDeckNameInput(e.target.value)}
            className={UI.input}
            placeholder="Enter deck name"
          />
        </InputField>

        <InputField label="Description">
          <textarea
            value={deckDescInput}
            onChange={(e) => setDeckDescInput(e.target.value)}
            className={`${UI.input} min-h-[90px] resize-y`}
            placeholder="Add an optional description..."
          />
        </InputField>
      </div>
    </Modal>
  );
}
