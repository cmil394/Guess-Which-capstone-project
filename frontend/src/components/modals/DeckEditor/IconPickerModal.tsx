import type { IconManifest } from "../../../pages/AdvancedDash/AdvDeckEditor";
import { Modal, BtnSecondary, } from "../QuickEdit/ModalUICmpnts";

export function IconPicker({
  open,
  onClose,
  onPick,
  manifest,
  customIcons,
  setCustomIcons,
  toSrc,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (path: string) => void;
  manifest: IconManifest | null;
  customIcons: string[];
  setCustomIcons: (u: string[] | ((p: string[]) => string[])) => void;
  toSrc: (p?: string) => string;
}) {
  if (!open) return null;

  // Collect icons from manifest + custom
  const items: string[] = [];
  if (manifest) {
    for (const [dir, files] of Object.entries(manifest)) {
      for (const f of files) {
        items.push(f.startsWith("/") ? f : `/${dir}/${f}`);
      }
    }
  }
  const all = [...items, ...customIcons];

  const handleUpload: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200 * 1024) {
      alert("Icon must be smaller than 200KB.");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setCustomIcons((prev) => [...prev, reader.result as string]);
    };
    reader.readAsDataURL(file);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Choose an Icon"
      size="lg"
      zIndex={1100}
    >
      {/* Override z-index to ensure this modal stacks above others */}
      <div className="relative z-[1100]">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-sky-200">Pick an Icon</h3>

          <div className="flex gap-2 items-center">
            <label className="cursor-pointer rounded-md bg-sky-600 text-white px-3 py-1 text-sm hover:bg-sky-700">
              + Add Icon
              <input
                type="file"
                accept="image/*"
                onChange={handleUpload}
                className="hidden"
              />
            </label>
            <BtnSecondary onClick={onClose}>Close</BtnSecondary>
          </div>
        </div>

        {/* Icon grid */}
        <div className="grid gap-3 grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 max-h-[70vh] overflow-auto mt-4">
          {all.map((p) => (
            <button
              key={p}
              onClick={() => onPick(p)}
              className="group relative rounded-lg border bg-white/10 p-2 hover:shadow-md hover:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400 transition"
            >
              <img
                src={toSrc(p)}
                alt=""
                className="block h-16 w-16 object-contain mx-auto"
              />
              <span className="absolute inset-x-1 bottom-1 truncate text-[10px] text-slate-300">
                {p.split("/").pop()}
              </span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}