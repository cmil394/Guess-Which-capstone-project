/* USAGE
* Import Component:    import { useConfirm } from "@/components/ConfirmModal";
* Inside page:   const confirm = useConfirm();
* Inside function (i.e.)   
  
  const ok = await confirm({
    title: "Leave lobby?",       //Modal Title
    message: "You’ll return to the home screen.",   //Modal Message
    confirmText: "Leave",   
    cancelText: "Stay",
  });

  if (!ok)  return;     not ok == false
  continue with function operation     ok == true 


*/

import { createContext, useContext, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import ModalShell from "./ModalShell";

type Options = {
  title?: string;
  message?: string | React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  dangerous?: boolean; // style confirm as destructive
  width?: number;
};

type ConfirmFn = (opts?: Options) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    open: boolean;
    opts: Options;
    resolve?: (v: boolean) => void;
  }>({ open: false, opts: {} });

  const confirm = useMemo<ConfirmFn>(
    () => (opts = {}) =>
      new Promise<boolean>((resolve) => {
        setState({ open: true, opts, resolve });
      }),
    []
  );

  const close = (value: boolean) => {
    state.resolve?.(value);
    setState((s) => ({ ...s, open: false, resolve: undefined }));
  };

  const {
    title = "Are you sure?",
    message = "This action cannot be undone.",
    confirmText = "Confirm",
    cancelText = "Cancel",
    dangerous = false,
    width = 420,
  } = state.opts;

  const modal = (
    <ModalShell
      open={state.open}
      onClose={() => close(false)}
      title={title}
      width={width}
    >
      <div className="space-y-5">
        <div className="text-slate-50/90 ">{message}</div>

        <div className="flex justify-end gap-2">
          <button
            onClick={() => close(false)}
            className="rounded-md border border-white/30 bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20"
          >
            {cancelText}
          </button>
          <button
            onClick={() => close(true)}
            autoFocus
            className={
              dangerous
                ? " btn-reset rounded-md bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
                : " btn-reset rounded-md bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sky-700"
            }
          >
            {confirmText}
          </button>
        </div>
      </div>
    </ModalShell>
  );

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {typeof document !== "undefined" ? createPortal(modal, document.body) : null}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return ctx;
}
