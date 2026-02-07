import { useEffect, useState } from "react";
import { Modal, BtnPrimary, BtnSecondary, UI } from "../QuickEdit/ModalUICmpnts";
import { api } from "../../../lib/http"; // Add this import

export function ColorPickerModal({
  open,
  onClose,
  colorTarget,
  currentColor,
  setCategoryColors,
  setHasChanges,
  deckId, // Add this prop
}: {
  open: boolean;
  onClose: () => void;
  colorTarget: string | null;
  currentColor?: string;
  setCategoryColors: (
    u: Record<string, string> | ((p: Record<string, string>) => Record<string, string>)
  ) => void;
  setHasChanges: (v: boolean) => void;
  deckId: string; // Add this type
}) {
  const [hex, setHex] = useState("#3b82f6");

  useEffect(() => {
    if (!open) return;
    const h = toHex(currentColor);
    if (h) setHex(h);
  }, [open, colorTarget, currentColor]);

  const handleSave = async () => {
    if (!colorTarget) return;
    
    const hslColor = hexToHslCss(hex);
    
    let updatedColors: Record<string, string> = {};
    setCategoryColors(prev => {
      updatedColors = { ...prev, [colorTarget]: hslColor };
      return updatedColors;
    });
    
    setHasChanges(true);
    
    try {
      await api.patch(`/api/decks/${deckId}`, {
        category_colors: updatedColors
      });
      console.log("Category colors saved to backend");
    } catch (error) {
      console.error("Failed to update category colors:", error);
    }
    
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Set color: ${colorTarget ?? ""}`}
      size="sm"
      zIndex={1100}
      footer={
        <>
          <BtnSecondary onClick={onClose}>Cancel</BtnSecondary>
          <BtnPrimary onClick={handleSave}>Save</BtnPrimary>
        </>
      }
    >
      <div className="space-y-4 text-sky-100">
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            className="h-10 w-14 cursor-pointer rounded"
          />
          <input
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            className={`${UI.input} flex-1`}
            placeholder="#RRGGBB"
          />
          <div className="h-10 w-10 rounded ring-1 ring-black/20" style={{ background: hex }} />
        </div>
      </div>
    </Modal>
  );
}

function hexToHslCss(hex: string) {
  let r = 0, g = 0, b = 0; const m = hex.replace("#", "");
  if (m.length === 3) { r = parseInt(m[0]+m[0],16); g = parseInt(m[1]+m[1],16); b = parseInt(m[2]+m[2],16); }
  else { r = parseInt(m.slice(0,2),16); g = parseInt(m.slice(2,4),16); b = parseInt(m.slice(4,6),16); }
  r/=255; g/=255; b/=255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b);
  let h=0, s=0, l=(max+min)/2, d=max-min;
  if (d) {
    s = d / (1 - Math.abs(2*l-1));
    switch (max) {
      case r: h=60*(((g-b)/d)%6); break;
      case g: h=60*(((b-r)/d)+2); break;
      case b: h=60*(((r-g)/d)+4); break;
    }
  }
  if (h<0) h+=360;
  return `hsl(${Math.round(h)} ${Math.round(s*100)}% ${Math.round(l*100)}%)`;
}

function toHex(input?: string): string | undefined {
  if (!input) return undefined;
  const s = input.trim();
  if (s.startsWith("#")) {
    if (s.length === 4) {
      const [_, r, g, b] = s;
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return s.substring(0, 7).toLowerCase();
  }
  const m = s.match(/hsl[a]?\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i);
  if (!m) return undefined;
  const h = parseFloat(m[1]);
  const ss = parseFloat(m[2]) / 100;
  const l = parseFloat(m[3]) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * ss;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m0 = l - c / 2;
  let r = 0, g = 0, b = 0;

  if (0 <= h && h < 60)      [r, g, b] = [c, x, 0];
  else if (60 <= h && h <120)[r, g, b] = [x, c, 0];
  else if (120<= h && h<180) [r, g, b] = [0, c, x];
  else if (180<= h && h<240) [r, g, b] = [0, x, c];
  else if (240<= h && h<300) [r, g, b] = [x, 0, c];
  else                        [r, g, b] = [c, 0, x];

  const to2 = (v: number) => {
    const n = Math.round((v + m0) * 255);
    return n.toString(16).padStart(2, "0");
  };
  return `#${to2(r)}${to2(g)}${to2(b)}`.toLowerCase();
}
