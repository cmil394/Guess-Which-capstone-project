// src/components/modals/AvatarPickerModal.tsx
import { useState } from "react";

export const AVATAR_PATHS = [
  "/Images/Avatar/icon_1_1.png",
  "/Images/Avatar/icon_1_2.png",
  "/Images/Avatar/icon_1_3.png",
  "/Images/Avatar/icon_1_4.png",
  "/Images/Avatar/icon_1_5.png",
  "/Images/Avatar/icon_2_1.png",
  "/Images/Avatar/icon_2_2.png",
  "/Images/Avatar/icon_2_3.png",
  "/Images/Avatar/icon_2_4.png",
  "/Images/Avatar/icon_2_5.png",
  "/Images/Avatar/icon_3_1.png",
  "/Images/Avatar/icon_3_2.png",
  "/Images/Avatar/icon_3_3.png",
  "/Images/Avatar/icon_3_4.png",
  "/Images/Avatar/icon_3_5.png",
];

interface AvatarPickerModalProps {
  open: boolean;
  selectedUrl?: string | null;
  onConfirm: (url: string) => void;
  onClose: () => void;
  pending?: boolean;
}

export default function AvatarPickerModal({
  open,
  selectedUrl,
  onConfirm,
  onClose,
  pending = false,
}: AvatarPickerModalProps) {
  const [tempSelected, setTempSelected] = useState<string | null>(selectedUrl ?? null);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl rounded-2xl backdrop-blur-xl modal-container-tw p-6">
        <h2 className="mb-6 text-center text-xl font-bold text-white">
          Choose your avatar!
        </h2>

        <div className="grid grid-cols-5 place-items-center gap-4">
          {AVATAR_PATHS.map((src) => (
            <button
              key={src}
              type="button"
              disabled={pending}
              onClick={() => setTempSelected(src)}
              className={`p-1 rounded-full border-4 transition ${
                tempSelected === src
                  ? "border-0 ring-4 ring-sky-400 shadow-[0_0_20px_rgba(255,255,0,0.1)] scale-110 transform"
                  : "border-transparent opacity-60 hover:opacity-90 hover:scale-105 hover:shadow-[0_0_10px_rgba(255,255,255,0.2)] transform"
              } ${pending ? "opacity-50 cursor-not-allowed" : ""}`}
            >
              <img src={src} alt="Avatar" className="h-16 w-16 rounded-full" />
            </button>
          ))}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            className="btn-indigo border-0 rounded px-7 py-2 text-slate-300"
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-sky border-0 rounded px-6 py-2 bg-sky-400 text-slate-900 font-semibold"
            onClick={() => {
              if (tempSelected) onConfirm(tempSelected);
            }}
            disabled={!tempSelected || pending}
          >
            {pending ? "Saving..." : "Select"}
          </button>
        </div>
      </div>
    </div>
  );
}
