import { Modal, BtnPrimary, BtnSecondary,  BtnDestructive } from "../QuickEdit/ModalUICmpnts";
import type { UICard } from "../../../pages/AdvancedDash/AdvDeckEditor";

export function CardPreviewModal({
  open,
  onClose,
  previewIndex,
  setPreviewIndex,
  cards,
  colorOf,
  withAlpha,
  toSrc,
  onEdit,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  previewIndex: number | null;
  setPreviewIndex: (v: number | null | ((p: number | null) => number | null)) => void;
  cards: UICard[];
  colorOf: (cat?: string) => string;
  withAlpha: (c: string, a?: number) => string;
  toSrc: (p?: string) => string;
  onEdit: (index: number) => void;
  onDelete: (id: string, title?: string) => void;
}) {
  if (!open || previewIndex == null || !cards[previewIndex]) return null;

  const previewCard = cards[previewIndex];
  const baseColor = previewCard.color || colorOf(previewCard.category);

  const S = {
    outerBg: {
      background: `linear-gradient(135deg, ${withAlpha(baseColor, 0.28)} 0%, ${withAlpha(baseColor, 0.12)} 100%)`,
      boxShadow: `inset 0 0 0 2px ${withAlpha(baseColor, 0.3)}`,
    },
    innerBox: {
      background: "#fff",
      borderRadius: "0.5rem",
      padding: "0.75rem",
      border: `2px solid ${withAlpha(baseColor, 0.35)}`,
      boxShadow: `inset 0 0 0 8px ${withAlpha(baseColor, 0.08)}`,
    },
    chipBg: {
      background: withAlpha(baseColor, 0.22),
      color: "rgb(15 23 42)",
      border: `1px solid ${withAlpha(baseColor, 0.35)}`,
    },
  } as const;

  const handlePrev = () => setPreviewIndex((i) => (i != null && i > 0 ? i - 1 : i));
  const handleNext = () => setPreviewIndex((i) => (i != null && i < cards.length - 1 ? i + 1 : i));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={previewCard.title || "Card Preview"}
      size="lg"
      //panelClassName="!w-fit !max-w-[92vw]"
      //bodyClassName="!p-0 !h-[calc(100dvh-160px)] !overflow-hidden"
      footer={
        <>
          <BtnSecondary onClick={onClose}>Close</BtnSecondary>
          <BtnSecondary onClick={() => onEdit(previewIndex)}>Edit</BtnSecondary>
          <BtnDestructive onClick={() => onDelete(previewCard.id, previewCard.title)}>
            Delete
          </BtnDestructive>
        </>
      }
    >
      <div className="space-y-4 max-h-[90vh] overflow-hidden">
        <div className="flex items-start justify-between">
          <div className="flex gap-2">
            <BtnSecondary onClick={handlePrev}> ‹ Prev </BtnSecondary>
            <BtnSecondary onClick={handleNext}>Next › </BtnSecondary>
          </div>
          <span className="text-xs text-slate-400 mt-2">
            Card {previewIndex + 1} of {cards.length}
          </span>
        </div>

        <div className="flex justify-center">
          <div
          className="rounded-xl bg-stone-200 p-[10px] shadow-xl
            w-[min(70vw,calc(60vh/1.5))]"
            style={{ aspectRatio: "2 / 3" }}
          >
            <div className="h-full w-full rounded-lg p-1" style={S.outerBg}>
              <div className="h-full w-full rounded-md flex flex-col gap-3" style={S.innerBox}>
                {/* Title */}
                <div className="rounded-sm bg-white px-3 py-2 ring-1 ring-black/10">
                  <span className="block truncate text-[15px] font-bold text-slate-900">
                    {previewCard.title || "Untitled"}
                  </span>
                </div>

                {/* Icon */}
                <div
                  className="w-full overflow-hidden rounded-sm ring-1 ring-black/10 flex items-center justify-center"
                  style={{ aspectRatio: "6 / 4" }}
                >
                  {previewCard.icon ? (
                    <img
                      src={toSrc(previewCard.icon)}
                      alt=""
                      className="h-full w-full object-contain p-6"
                    />
                  ) : (
                    <div className="h-full w-full bg-gradient-to-tr from-stone-300 via-stone-200 to-stone-100" />
                  )}
                </div>

                {/* Category */}
                <div className="rounded-sm px-3 py-2 text-[12px] ring-1 ring-black/10" style={S.chipBg}>
                  {previewCard.category || "—"}
                </div>

                {/* Description */}
                <div className="grow rounded-sm bg-white p-3 text-[12px] leading-6 text-slate-800 ring-1 ring-black/10 overflow-auto">
                  {previewCard.description || "No description."}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
