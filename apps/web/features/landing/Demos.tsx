"use client";
/** Self-running product previews for the landing page. They illustrate the UI; they don't show live data. */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, MapPin, Search, Sparkles } from "lucide-react";

const QUERIES = [
  { q: "Augmentin 625mg", rows: [["Noor Pharmacy", "0.8 km", "Rs 1,240", "In stock"], ["Rehmat Chemist", "1.9 km", "Rs 1,195", "Low stock"], ["Sehat Plus Pharmacy", "2.4 km", "Rs 1,260", "In stock"]] },
  { q: "Panadol Extra", rows: [["Madina Medical Store", "0.5 km", "Rs 180", "In stock"], ["Hayat Pharmacy", "1.1 km", "Rs 175", "In stock"], ["Iqbal Chemist", "3.0 km", "Rs 182", "In stock"]] },
  { q: "Ventolin inhaler", rows: [["Shifa Care Pharmacy", "1.3 km", "Rs 495", "In stock"], ["Zam Zam Pharmacy", "2.7 km", "Rs 510", "Low stock"], ["Raza Medicos", "4.2 km", "Rs 490", "In stock"]] },
];

export function SearchDemo() {
  const [qi, setQi] = useState(0);
  const [typed, setTyped] = useState("");
  const [showRows, setShowRows] = useState(false);
  useEffect(() => {
    const target = QUERIES[qi].q;
    let i = 0; setTyped(""); setShowRows(false);
    const typer = setInterval(() => {
      i++; setTyped(target.slice(0, i));
      if (i >= target.length) { clearInterval(typer); setTimeout(() => setShowRows(true), 250); }
    }, 70);
    const next = setTimeout(() => setQi((x) => (x + 1) % QUERIES.length), 5200);
    return () => { clearInterval(typer); clearTimeout(next); };
  }, [qi]);
  return (
    <div className="rounded-xl border border-white/10 bg-navy-950/60 p-3 backdrop-blur">
      <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white">
        <Search className="h-4 w-4 text-cyan-glow" /><span className="caret">{typed}</span>
      </div>
      <ul className="mt-2 min-h-[150px] space-y-1.5">
        <AnimatePresence mode="popLayout">
          {showRows && QUERIES[qi].rows.map((r, i) => (
            <motion.li key={qi + r[0]} initial={{ opacity: 0, y: 10, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0 }} transition={{ delay: i * 0.12 }}
              className="flex items-center gap-3 rounded-lg bg-white/[0.04] px-3 py-2 text-xs text-white/80">
              <MapPin className="h-3.5 w-3.5 text-cyan-glow" /><span className="flex-1 truncate font-medium text-white">{r[0]}</span>
              <span className="text-white/50">{r[1]}</span><span className="num w-16 text-right font-semibold text-white">{r[2]}</span>
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${r[3] === "Low stock" ? "bg-amber-400/15 text-amber-300" : "bg-emerald-400/15 text-emerald-300"}`}>{r[3]}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

const STAGES = ["Reserved", "Confirmed", "Ready", "Collected"];
export function ReservationDemo() {
  const [s, setS] = useState(0);
  useEffect(() => { const id = setInterval(() => setS((x) => (x + 1) % (STAGES.length + 1)), 1300); return () => clearInterval(id); }, []);
  return (
    <div>
      <div className="flex items-center justify-between text-xs text-white/60"><span className="font-mono text-white">MN-48K2</span><span>Augmentin 625mg × 2</span></div>
      <div className="relative mt-5">
        <div className="absolute left-3 right-3 top-3 h-0.5 rounded bg-white/10" />
        <motion.div className="absolute left-3 top-3 h-0.5 rounded bg-gradient-to-r from-electric-400 to-cyan-glow" animate={{ width: `calc(${(Math.min(s, STAGES.length - 1) / (STAGES.length - 1)) * 100}% - 24px)` }} transition={{ duration: 0.6, ease: "easeInOut" }} />
        <ol className="relative flex justify-between">
          {STAGES.map((st, i) => {
            const done = i < s, cur = i === s;
            return (
              <li key={st} className="flex flex-col items-center gap-2">
                <motion.span animate={{ scale: cur ? 1.15 : 1 }} className={`grid h-6 w-6 place-items-center rounded-full border text-[10px] ${done ? "border-cyan-glow bg-cyan-glow text-navy-950" : cur ? "border-cyan-glow bg-navy-900 text-cyan-glow" : "border-white/15 bg-navy-900 text-white/30"}`}>
                  {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </motion.span>
                <span className={`text-[11px] ${done || cur ? "text-white" : "text-white/40"}`}>{st}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

const CHAT = [
  { me: true, t: "panadol kahan milegi?" },
  { me: false, t: "Panadol 500mg is in stock at 14 verified pharmacies. Lowest Rs 175 at Hayat Pharmacy, 1.1 km away." },
  { me: true, t: "what dose for my child?" },
  { me: false, t: "I can't give dosing advice — please ask a doctor or the pharmacist. I can find a pharmacy near you." },
];
export function ChatDemo() {
  const [n, setN] = useState(0);
  useEffect(() => { const id = setInterval(() => setN((x) => (x >= CHAT.length + 1 ? 0 : x + 1)), 1500); return () => clearInterval(id); }, []);
  return (
    <div className="flex min-h-[190px] flex-col justify-end gap-2">
      <AnimatePresence initial={false}>
        {CHAT.slice(0, Math.min(n, CHAT.length)).map((m, i) => (
          <motion.div key={i} layout initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
            className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${m.me ? "self-end rounded-br-md bg-electric text-white" : "self-start rounded-bl-md border border-white/10 bg-white/[0.06] text-white/85"}`}>
            {!m.me && <Sparkles className="mb-0.5 mr-1 inline h-3 w-3 text-cyan-glow" />}{m.t}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

const PINS = [[22, 38], [48, 26], [70, 52], [36, 66], [62, 78], [82, 30]];
export function MapDemo() {
  return (
    <div className="relative h-44 overflow-hidden rounded-xl border border-white/10 bg-[#0a1a24]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        {Array.from({ length: 9 }).map((_, i) => <line key={`h${i}`} x1="0" x2="100" y1={i * 12.5} y2={i * 12.5} stroke="rgba(255,255,255,.05)" strokeWidth=".4" />)}
        {Array.from({ length: 9 }).map((_, i) => <line key={`v${i}`} y1="0" y2="100" x1={i * 12.5} x2={i * 12.5} stroke="rgba(255,255,255,.05)" strokeWidth=".4" />)}
        <path d="M0 60 C 20 55, 30 70, 50 62 S 80 40, 100 48" stroke="rgba(255,255,255,.12)" strokeWidth="3" fill="none" />
        <path d="M30 0 C 34 30, 26 60, 40 100" stroke="rgba(255,255,255,.09)" strokeWidth="2" fill="none" />
        <path d="M50 50 L 48 26 L 70 52 L 62 78" stroke="#5BD6A4" strokeWidth=".8" fill="none" strokeDasharray="120" strokeDashoffset="120" style={{ animation: "draw 3s ease-in-out infinite alternate" }} />
      </svg>
      <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2"><span className="ping-soft absolute inset-0 rounded-full bg-sky-400" /><span className="absolute inset-0 rounded-full border-2 border-white bg-sky-500" /></span>
      {PINS.map(([x, y], i) => (
        <span key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%` }}>
          <span className="ping-soft absolute inset-0 rounded-md bg-cyan-glow/60" style={{ animationDelay: `${i * 0.35}s` }} />
          <span className="relative grid h-5 w-5 place-items-center rounded-md bg-gradient-to-b from-emerald-400 to-electric text-white shadow-lg">
            <svg viewBox="0 0 32 32" className="h-3 w-3"><path d="M12.5 6.5h7v6h6v7h-6v6h-7v-6h-6v-7h6z" fill="currentColor" /></svg>
          </span>
        </span>
      ))}
    </div>
  );
}

export function StockDemo() {
  const bars = [82, 64, 38, 91, 22, 70, 55, 88];
  return (
    <div className="flex h-28 items-end gap-2">
      {bars.map((b, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1">
          <div className="relative w-full overflow-hidden rounded-md bg-white/5" style={{ height: 96 }}>
            <div className={`absolute bottom-0 w-full origin-bottom rounded-md ${b < 30 ? "bg-gradient-to-t from-amber-500 to-amber-300" : "bg-gradient-to-t from-electric to-cyan-glow"}`}
              style={{ height: `${b}%`, animation: `bar-grow 1.2s ${i * 0.08}s cubic-bezier(.2,.7,.2,1) both` }} />
          </div>
        </div>
      ))}
    </div>
  );
}
