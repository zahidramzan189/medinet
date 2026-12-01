"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Clock3, MapPin, MessageSquare, Pill, Receipt, RotateCcw, Send, Truck, X } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type LinkT = { label: string; href: string };
type CardT = { type: "medicine" | "pharmacy" | "reservation"; id: number; title: string; subtitle?: string; price?: number | null; in_stock?: number; distance_km?: number | null; is_24_hours?: boolean; offers_delivery?: boolean; href: string };
type Msg = { from: "bot" | "me"; text: string; links?: LinkT[]; suggestions?: string[]; cards?: CardT[]; failed?: boolean };
type Reply = { reply: string; intent: string; suggestions: string[]; links: LinkT[]; cards?: CardT[]; source: string };

const HIDE_ON = ["/login", "/admin-login", "/register", "/reset-password", "/forgot-password"];
const GREETING: Msg = {
  from: "bot",
  text: "Hi, I'm the MediNet assistant. Type a medicine name and I'll check live stock and prices at verified pharmacies. I can't give medical advice.",
  suggestions: ["Panadol 500mg", "Pharmacies near me", "Track my reservation"],
};

/** Works even when the API is down: basic navigation answers so the assistant never just "breaks". */
function offlineReply(text: string): Msg {
  const t = text.toLowerCase();
  if (/pharmac|chemist|near/.test(t)) return { from: "bot", text: "I can't reach the server right now, but you can still open the pharmacy map.", links: [{ label: "Pharmacy map", href: "/customer/pharmacies" }], failed: true };
  if (/reserv|order|booking|track|cancel/.test(t)) return { from: "bot", text: "I can't reach the server right now. Your reservations are listed under My Reservations.", links: [{ label: "My reservations", href: "/customer/reservations" }], failed: true };
  return { from: "bot", text: "I can't reach the MediNet server right now. Check that the API is running, then try again. You can still search directly:", links: [{ label: `Search “${text.slice(0, 40)}”`, href: `/customer/search/results?q=${encodeURIComponent(text.slice(0, 60))}` }], failed: true };
}

function readLoc(): { lat: number; lng: number } | null {
  try { const s = localStorage.getItem("medinet.location"); if (!s) return null; const l = JSON.parse(s); return typeof l.lat === "number" ? { lat: l.lat, lng: l.lng } : null; } catch { return null; }
}

function ResultCard({ c, onGo }: { c: CardT; onGo: () => void }) {
  const Icon = c.type === "medicine" ? Pill : c.type === "pharmacy" ? MapPin : Receipt;
  return (
    <Link href={c.href} onClick={onGo} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-electric/50">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-electric-100 text-electric"><Icon className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-navy-900">{c.title}</span>
        <span className="block truncate text-xs text-slate-500">{c.subtitle}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-slate-500">
          {c.type === "medicine" && <span className={c.in_stock ? "text-emerald-700" : "text-red-600"}>{c.in_stock ? `${c.in_stock} in stock` : "Out of stock"}</span>}
          {c.distance_km != null && <span>{c.distance_km} km</span>}
          {c.is_24_hours && <span className="inline-flex items-center gap-0.5"><Clock3 className="h-3 w-3" />24h</span>}
          {c.offers_delivery && <span className="inline-flex items-center gap-0.5"><Truck className="h-3 w-3" />Delivery</span>}
        </span>
      </span>
      {c.price != null && <span className="num shrink-0 text-sm font-semibold text-navy-900">Rs {Math.round(c.price).toLocaleString()}</span>}
    </Link>
  );
}

export function ChatWidget() {
  const path = usePathname();
  const { user } = useAuth();
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const end = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastText = useRef("");

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 150); }, [open]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, []);
  // close the panel when the user navigates to another page
  useEffect(() => { setOpen(false); }, [path]);

  if (!mounted) return null;
  if (HIDE_ON.some((p) => path?.startsWith(p))) return null;

  async function send(raw: string, retry = false) {
    const text = raw.trim();
    if (!text || busy) return;
    lastText.current = text;
    if (!retry) setMsgs((m) => [...m, { from: "me", text }]);
    else setMsgs((m) => m.filter((x, i) => !(i === m.length - 1 && x.failed)));
    setInput("");
    setBusy(true);
    try {
      const loc = readLoc();
      const r = await api<Reply>("/ai/chat", { method: "POST", body: { message: text.slice(0, 1000), ...(loc ? { lat: loc.lat, lng: loc.lng } : {}) } });
      setMsgs((m) => [...m, { from: "bot", text: r.reply, links: r.links, suggestions: r.suggestions, cards: r.cards }]);
    } catch (e) {
      if (e instanceof ApiError && e.status && e.status !== 0) {
        const text = e.status === 429 ? "You're sending messages quickly — wait a few seconds and try again." : e.status >= 500 ? "The server hit an error answering that. Try again, or rephrase with just the medicine name." : e.message;
        setMsgs((m) => [...m, { from: "bot", text, failed: true }]);
      } else {
        setMsgs((m) => [...m, offlineReply(text)]);
      }
    } finally { setBusy(false); }
  }

  const last = msgs[msgs.length - 1];

  return createPortal(
    <>
      {/* Fixed wrapper keeps the button in the bottom-right corner on every scroll position */}
      <div
        className="fixed right-5 z-[70]"
        style={{ position: "fixed", right: "1.25rem", bottom: "max(1.25rem, env(safe-area-inset-bottom))" }}
      >
        <button onClick={() => setOpen(!open)} aria-label={open ? "Close assistant" : "Open MediNet assistant"} aria-expanded={open}
          className="beam relative flex h-12 items-center gap-2 rounded-full bg-[#07111d] pl-4 pr-5 text-sm font-semibold text-white shadow-[0_12px_40px_-10px_rgba(19,160,110,.75)] transition hover:scale-[1.03]">
          {open ? <X className="h-5 w-5" /> : <MessageSquare className="h-5 w-5 text-cyan-glow" />}<span className="hidden sm:inline">{open ? "Close" : "Ask MediNet"}</span>
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }} transition={{ duration: 0.18 }}
            style={{ transformOrigin: "bottom right", position: "fixed", bottom: "calc(max(1.25rem, env(safe-area-inset-bottom)) + 3.75rem)" }}
            className="right-3 z-[70] flex h-[min(600px,calc(100dvh-110px))] w-[min(94vw,400px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_60px_-20px_rgba(14,26,43,.45)] sm:right-5"
            role="dialog" aria-label="MediNet assistant">
            <div className="relative flex items-center gap-3 overflow-hidden bg-[#07111d] px-4 py-3.5 text-white"><div className="pointer-events-none absolute -left-10 -top-16 h-40 w-40 rounded-full bg-electric/40 blur-3xl" />
              <span className="relative grid h-9 w-9 place-items-center rounded-lg bg-electric text-white">
                <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden><path d="M12.5 6.5h7v6h6v7h-6v6h-7v-6h-6v-7h6z" fill="currentColor" /></svg>
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#07111d] bg-emerald-400" />
              </span>
              <div className="relative flex-1"><p className="text-sm font-semibold">MediNet assistant</p><p className="text-xs text-white/50">Stock, prices and pharmacies · not medical advice</p></div>
              <button onClick={() => setMsgs([GREETING])} className="relative rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Start a new conversation" title="New conversation"><RotateCcw className="h-4 w-4" /></button>
              <button onClick={() => setOpen(false)} className="relative rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Close assistant" title="Close"><X className="h-4 w-4" /></button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto bg-slate-50/60 p-4" aria-live="polite">
              {msgs.map((m, i) => (
                <div key={i} className={m.from === "me" ? "flex justify-end" : ""}>
                  <div className={m.from === "me" ? "max-w-[85%] rounded-2xl rounded-br-md bg-navy-900 px-3.5 py-2.5 text-sm text-white" : "max-w-[92%]"}>
                    {m.from === "bot" ? <div className={`rounded-2xl rounded-bl-md border px-3.5 py-2.5 text-sm ${m.failed ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-200 bg-white text-navy-900"}`}>{m.text}</div> : m.text}
                    {m.cards && m.cards.length > 0 && <div className="mt-2 space-y-1.5">{m.cards.map((c) => <ResultCard key={`${c.type}-${c.id}`} c={c} onGo={() => setOpen(false)} />)}</div>}
                    {m.links && m.links.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">{m.links.map((l) => <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg bg-electric-100 px-2.5 py-1 text-xs font-semibold text-electric-600 hover:bg-electric-100/70">{l.label}</Link>)}</div>
                    )}
                    {m.failed && i === msgs.length - 1 && <button onClick={() => send(lastText.current, true)} className="mt-2 text-xs font-semibold text-electric-600 hover:underline">Try again</button>}
                  </div>
                </div>
              ))}
              {busy && <div className="flex w-fit gap-1 rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3" aria-label="Assistant is typing">{[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" style={{ animationDelay: `${d * 120}ms` }} />)}</div>}
              <div ref={end} />
            </div>

            {!busy && last.from === "bot" && last.suggestions && last.suggestions.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 px-3 pt-2.5">
                {last.suggestions.map((s) => <button key={s} onClick={() => send(s)} className="shrink-0 rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-700 hover:border-electric/50 hover:text-electric-600">{s}</button>)}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 p-3">
              <label htmlFor="chat-input" className="sr-only">Message</label>
              <input ref={inputRef} id="chat-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={1000} autoComplete="off"
                placeholder={user?.role === "pharmacist" ? "Ask about inventory or reservations…" : "Type a medicine or ask a question…"}
                className="h-10 flex-1 rounded-xl border border-slate-300/80 bg-white px-3.5 text-sm outline-none focus:border-electric focus:ring-4 focus:ring-electric/15" />
              <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="grid h-10 w-10 place-items-center rounded-xl bg-electric text-white transition hover:bg-electric-600 disabled:opacity-40"><Send className="h-4 w-4" /></button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body
  );
}