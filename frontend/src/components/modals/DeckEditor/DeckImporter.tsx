import { useMemo, useRef, useState } from "react";
import type { CardDTO } from "../../../pages/types";
import { Modal, BtnPrimary, BtnSecondary } from "../QuickEdit/ModalUICmpnts";
import { Action } from "../../advanced/AdvancedUI";
import { Upload } from "lucide-react";

export type DeckImportProps = {
  onImported: (result: { cards: (CardDTO & { tags?: string[] })[]; warnings: string[] }) => void;
  label?: string;
  accept?: Array<"csv" | "txt">;
  showPreview?: boolean;
  className?: string;
  showTemplateButtons?: boolean;
};

// ===== Helpers =====
function slugify(input: string): string {
  const base = input.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return base || "card";
}
function makeIdFromTitle(title: string, used: Set<string>): string {
  const base = slugify(title);
  let id = base, i = 2;
  while (used.has(id)) id = `${base}-${i++}`;
  used.add(id);
  return id;
}
function parseTags(raw?: string): string[] | undefined {
  if (!raw) return undefined;
  const arr = raw
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return arr.length ? Array.from(new Set(arr)) : undefined;
}
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else inQ = !inQ;
    } else if (ch === "," && !inQ) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}
function parseCSV(text: string) {
  const rows: Array<{ title: string; description: string; category: string; tags?: string[] }> = [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length);
  if (!lines.length) return rows;

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);
  const tIdx = idx("title"),
    dIdx = idx("description"),
    cIdx = idx("category");
  const tagIdx = (() => {
    for (const k of ["tags", "tag"]) {
      const i = idx(k);
      if (i >= 0) return i;
    }
    return -1;
  })();
  if (tIdx === -1 || dIdx === -1)
    throw new Error("CSV must include 'title' and 'description' headers.");

  for (let L = 1; L < lines.length; L++) {
    const cols = splitCsvLine(lines[L]);
    if (!cols.length || cols.every((c) => !c)) continue;
    rows.push({
      title: cols[tIdx] || "",
      description: cols[dIdx] || "",
      category: cIdx >= 0 ? cols[cIdx] : "",
      tags: tagIdx >= 0 ? parseTags(cols[tagIdx]) : undefined,
    });
  }
  return rows;
}
function parseTXT(text: string) {
  const rows: Array<{ title: string; description: string; category: string; tags?: string[] }> = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const parts = trimmed.split("|").map((p) => p.trim());
    const [title, description, category, rawTags] = parts;
    if (!title || !description) continue;
    rows.push({
      title,
      description,
      category: category || "",
      tags: parseTags(rawTags),
    });
  }
  return rows;
}
function importDeckText(
  text: string,
  format: "csv" | "txt"
): { cards: (CardDTO & { tags?: string[] })[]; warnings: string[] } {
  const raw = format === "csv" ? parseCSV(text) : parseTXT(text);
  const warnings: string[] = [];
  const usedIds = new Set<string>();
  const titleSeen = new Set<string>();
  const cards: (CardDTO & { tags?: string[] })[] = [];

  raw.forEach((r, idx) => {
    if (!r.title || !r.description) {
      warnings.push(`Row ${idx + 1}: missing title or description; skipped.`);
      return;
    }
    const key = r.title.trim().toLowerCase();
    if (titleSeen.has(key))
      warnings.push(`Row ${idx + 1}: duplicate title "${r.title}"; id will be deduped.`);
    titleSeen.add(key);
    const id = makeIdFromTitle(r.title, usedIds);
    cards.push({
      id,
      title: r.title.trim(),
      description: r.description.trim(),
      category: r.category?.trim() || "",
      tags: r.tags,
    });
  });
  return { cards, warnings };
}

export default function DeckImport({
  onImported,
  label = "Import deck",
  accept = ["csv", "txt"],
  showPreview = true,
  className,
}: DeckImportProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [cards, setCards] = useState<CardDTO[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [fileName, setFileName] = useState<string>("");

  const acceptAttr = useMemo(() => {
    const exts = new Set<string>();
    if (accept.includes("csv")) exts.add(".csv");
    if (accept.includes("txt")) exts.add(".txt");
    return Array.from(exts).join(",");
  }, [accept]);

  function triggerPick() {
    inputRef.current?.click();
  }

  async function handleFile(file: File) {
    const text = await file.text();
    const ext = file.name.toLowerCase().endsWith(".csv") ? "csv" : "txt";
    const result = importDeckText(text, ext as "csv" | "txt");
    setCards(result.cards);
    setWarnings(result.warnings);
    setFileName(file.name);
    if (showPreview) setPreviewOpen(true);
    else onImported(result);
  }

  function onConfirm() {
    onImported({ cards, warnings });
    setPreviewOpen(false);
  }

  return (
    <div className={"relative flex items-center gap-3 w-full " + (className || "")}>
      <input
        ref={inputRef}
        type="file"
        accept={acceptAttr}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.currentTarget.value = "";
        }}
      />

      <Action
        icon={<Upload className="h-5 w-5" />}
        label={label}
        onClick={triggerPick}
        className="w-full justify-center"
      />

      {/* Preview Modal */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title="Import preview"
        size="lg"
        footer={
          <>
            <BtnSecondary onClick={() => setPreviewOpen(false)}>Cancel</BtnSecondary>
            <BtnPrimary onClick={onConfirm}>Import {cards.length} cards</BtnPrimary>
          </>
        }
      >
        <div className="space-y-4">
          <div className="text-sm text-gray-500">
            {fileName} • {cards.length} cards • {warnings.length} warnings
          </div>

          {warnings.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl p-3">
              <div className="font-medium mb-1">Warnings</div>
              <ul className="list-disc ml-5 space-y-1">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="border rounded-xl overflow-hidden">
            <table className="min-w-full text-sm">
              <thead className="bg-white/80 text-gray-600 2xl:text-lg">
                <tr>
                  <th className="text-left px-3 py-2">ID</th>
                  <th className="text-left px-3 py-2">Title</th>
                  <th className="text-left px-3 py-2">Description</th>
                  <th className="text-left px-3 py-2">Category</th>
                  <th className="text-left px-3 py-2">Tags</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="px-3 py-2 text-slate-200 whitespace-nowrap 2xl:text-lg">{c.id}</td>
                    <td className="px-3 py-2 font-medium 2xl:text-lg">{c.title}</td>
                    <td className="px-3 py-2 text-slate-300 2xl:text-lg">{c.description}</td>
                    <td className="px-3 py-2 2xl:text-lg">
                      {c.category || <span className="text-gray-400">—</span>}
                    </td>
                    <td className="px-3 py-2">
                      {Array.isArray((c as any).tags) && (c as any).tags!.length
                        ? (c as any).tags!.join(", ")
                        : <span className="text-gray-400 2xl:text-lg">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Modal>
    </div>
  );
}
