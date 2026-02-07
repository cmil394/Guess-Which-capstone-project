// src/components/modals/EditClassModal.tsx
import { useState } from "react";
import type { ClassRoomBase, ClassRoomPatch } from "../../../pages/types";
import { BtnPrimary, BtnSecondary, InputField, UI, Modal, InputDropdown } from "./ModalUICmpnts";

export function EditClassModal({
  classroom,
  onClose,
  onSave,
  open = true, // add open prop if you want to control visibility
}: {
  classroom: ClassRoomBase;
  onClose: () => void;
  onSave: (patch: ClassRoomPatch) => void | Promise<void>;
  open?: boolean;
}) {
  const [name, setName] = useState(classroom.name);
  const [description, setDescription] = useState<string>(classroom.description ?? "");
  const [isOpenJoin, setIsOpenJoin] = useState<boolean>(classroom.open);
  const [loading, setLoading] = useState<boolean>(false);

  const save = async () => {
    setLoading(true);
    try {
      const patch: ClassRoomPatch = {
        name: name.trim(),
        description: description.trim(),
        open: isOpenJoin,
      };
      await onSave(patch);
      onClose(); // close on success (optional)
    } finally {
      setLoading(false);
    }
  };

return (
  <Modal
    open={open}
    title="Edit Classroom"
    size="sm"
    loading={loading}
    onClose={onClose}
    footer={
      <>
        <BtnSecondary onClick={onClose} disabled={loading}>
          Cancel
        </BtnSecondary>
        <BtnPrimary onClick={save} loading={loading}>
          Save
        </BtnPrimary>
      </>
    }
  >
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <InputField label="Name">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={UI.input}
          disabled={loading}
        />
      </InputField>

      <InputField label="Description">
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={UI.input}
          disabled={loading}
        />
      </InputField>

      <InputDropdown
        label="Student Join Status"
        value={isOpenJoin ? "true" : "false"}
        onChange={(e) => setIsOpenJoin(e.target.value === "true")}
        options={[
          { label: "Open", value: "true" },
          { label: "Closed", value: "false" },
        ]}
        disabled={loading}
      />
    </div>
  </Modal>
);
}
