"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { Button } from "./button";
import { Textarea } from "./form";

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
            initial={{ y: 20, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, opacity: 0 }}
            className={`card max-h-[90vh] w-full overflow-y-auto p-6 outline-none ${wide ? "max-w-2xl" : "max-w-md"}`}>
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="text-lg font-semibold">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-navy-900/50 hover:bg-navy-900/5"><X className="h-5 w-5" /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, body, confirmLabel = "Confirm", tone = "primary", withNote, notePlaceholder, loading }: {
  open: boolean; onClose: () => void; onConfirm: (note?: string) => void; title: string; body: string; confirmLabel?: string;
  tone?: "primary" | "danger"; withNote?: boolean | "required"; notePlaceholder?: string; loading?: boolean;
}) {
  const [note, setNote] = useState("");
  const disabled = withNote === "required" && !note.trim();
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-sm text-navy-900/70">{body}</p>
      {withNote && <Textarea className="mt-4" placeholder={notePlaceholder || "Add a note (optional)"} value={note} onChange={(e) => setNote(e.target.value)} />}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} loading={loading} disabled={disabled} onClick={() => onConfirm(note || undefined)}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}
