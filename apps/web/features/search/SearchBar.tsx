"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

type Suggestion = { id: number; label: string; generic: string; form: string };

export function SearchBar({ initial = "", large, dark, basePath = "/customer/search/results" }: { initial?: string; large?: boolean; dark?: boolean; basePath?: string }) {
  const [q, setQ] = useState(initial);
  const [sugs, setSugs] = useState<Suggestion[]>([]);
  const [focus, setFocus] = useState(false);
  const [hi, setHi] = useState(-1);
  const router = useRouter();

  useEffect(() => setQ(initial), [initial]);
  useEffect(() => {
    if (q.trim().length < 2) { setSugs([]); return; }
    const t = setTimeout(() => api<Suggestion[]>("/search/suggest", { query: { q } }).then(setSugs).catch(() => setSugs([])), 200);
    return () => clearTimeout(t);
  }, [q]);

  const go = (term: string) => { if (term.trim()) { setFocus(false); router.push(`${basePath}?q=${encodeURIComponent(term.trim())}`); } };

  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); go(hi >= 0 ? sugs[hi].label : q); }} className="relative w-full">
      <div className={cn("flex items-center gap-2 rounded-2xl p-2 transition", dark ? "beam border border-white/10 bg-navy-950/70 shadow-[0_20px_60px_-20px_rgba(19,160,110,.55)] backdrop-blur-xl focus-within:border-cyan-glow/40" : "bg-white shadow-card ring-1 ring-slate-200 focus-within:ring-2 focus-within:ring-electric/40")}>
        <Search className={cn("ml-3 h-5 w-5 shrink-0", dark ? "text-cyan-glow" : "text-electric")} aria-hidden />
        <label htmlFor="medicine-search" className="sr-only">Search medicine by brand, generic name or ingredient</label>
        <input id="medicine-search" value={q} autoComplete="off" onChange={(e) => { setQ(e.target.value); setHi(-1); }}
          onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, sugs.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, -1)); }
          }}
          placeholder="Search Panadol 500mg, amoxicillin, insulin…" role="combobox" aria-expanded={focus && sugs.length > 0} aria-controls="search-suggestions"
          className={cn("min-w-0 flex-1 bg-transparent outline-none", large ? "h-12 text-lg" : "h-10 text-sm", dark ? "text-white placeholder:text-white/40" : "placeholder:text-navy-900/40")} />
        <button type="submit" className={cn("btn-shine btn-glow rounded-xl bg-gradient-to-b from-[#16b37b] to-electric font-semibold text-white transition hover:brightness-110", large ? "px-7 py-3.5" : "px-5 py-2.5 text-sm")}>Search</button>
      </div>
      {focus && sugs.length > 0 && (
        <ul id="search-suggestions" role="listbox" className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-2xl border border-navy-900/5 bg-white shadow-lift">
          {sugs.map((s, i) => (
            <li key={s.id} role="option" aria-selected={i === hi}>
              <button type="button" onMouseDown={() => go(s.label)} className={cn("flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-ice-50", i === hi && "bg-ice-50")}>
                <span className="font-medium text-navy-900">{s.label}</span><span className="text-xs text-navy-900/50">{s.generic} · {s.form}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
