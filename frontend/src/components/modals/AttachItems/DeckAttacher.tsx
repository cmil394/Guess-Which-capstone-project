// src/components/modals/DeckAttachModal.tsx
import AttachItemsModal from "./AttachItems";
import type { AttachItem } from "./AttachItems";
import type { ClassRoomDTO, DeckDTO, ClassRoomPatch } from "../../../pages/types";

type Props = {
  open: boolean;
  classroom: ClassRoomDTO;     // full DTO for display
  myDecks: DeckDTO[];
  onClose: () => void;
  onSave: (patch: ClassRoomPatch) => void | Promise<void>; // like EditClassModal
};

export default function DeckAttachModal({
  open,
  classroom,
  myDecks,
  onClose,
  onSave,
}: Props) {
  const initialSelectedIds = (classroom.decks ?? []).map((d: string | DeckDTO) =>
    typeof d === "string" ? d : d.id
  );
  const items: AttachItem[] = myDecks.map(d => ({
    id: d.id,
    name: d.name,
    description: d.description,
  }));

  return (
    <AttachItemsModal
      open={open}
      title="Attach decks"
      items={items}
      initialSelectedIds={initialSelectedIds}
      onClose={onClose}
      onSave={async (ids) => {
        try {
          await onSave({ decks: ids });
        } catch (e) {
          alert("[DeckAttachModal] onSave() failed: " + e);
        }
      }}
    />
  );
}