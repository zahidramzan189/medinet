"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CornerDownLeft, Search } from "lucide-react";
import type { NavGroup } from "./nav-config";

/** Ctrl/⌘+K launcher: jump to any page, or search a medicine straight from the dashboard. */
export function CommandPalette({ open, onClose, groups, searchBase }: { open: boolean; onClose: () => void; groups: NavGroup[]; searchBase?: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const items = useMemo(() => {
    const all = groups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.title || "Navigation" })));
    const f = q.trim().toLowerCase();
    const hits = f ? all.filter((x) => x.label.toLowerCase().includes(f) || x.group.toLowerCase().includes(f)) : all;
    return searchBase && f.length > 1 ? [{ href: `${searchBase}?q=${encodeURIComponent(q.trim())}`, label: `Search medicines for “${q.trim()}”`, icon: Search, group: "Search" }, ...hits] : hits;
  }, [groups, q, searchBase]);

  useEffect(() => { if (open) { setQ(""); setI(0); setTimeout(() => input.current?.focus(), 30); } }, [open]);
  useEffect(() => setI(0), [q]);
  const go = (href: string) => { onClose(); router.push(href); };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-start justify-center bg-navy-950/50 px-4 pt-[12vh] backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div role="dialog" aria-label="Command palette" onMouseDown={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: -12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.97 }} transition={{ duration: 0.16 }}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_30px_80px_-20px_rgba(5,11,20,.55)]">
            <div className="flex items-center gap-3 border-b border-slate-100 px-4">
              <Search className="h-5 w-5 text-slate-400" />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jump to a page or search a medicine…"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(items.length - 1, x + 1)); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
                  if (e.key === "Enter" && items[i]) go(items[i].href);
                  if (e.key === "Escape") onClose();
                }}
                className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-slate-400" />
              <kbd className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-500">Esc</kbd>
            </div>
            <ul className="max-h-[50vh] overflow-y-auto p-2">
              {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-slate-500">No pages match “{q}”.</li>}
              {items.map((it, k) => (
                <li key={it.href + k}>
                  <button onMouseEnter={() => setI(k)} onClick={() => go(it.href)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${k === i ? "bg-electric-100/70 text-electric-600" : "text-slate-700"}`}>
                    <it.icon className={`h-[18px] w-[18px] ${k === i ? "text-electric" : "text-slate-400"}`} />
                    <span className="flex-1">{it.label}</span><span className="text-xs text-slate-400">{it.group}</span>
                    {k === i && <CornerDownLeft className="h-3.5 w-3.5" />}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
