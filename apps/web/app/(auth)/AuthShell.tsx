"use client";
import { motion } from "framer-motion";
import { BadgeCheck, Clock3, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Aurora } from "@/components/fx";
import { NetworkGlobe } from "@/components/fx/NetworkGlobe";

const POINTS = [
  { icon: BadgeCheck, title: "Verified only", text: "Every pharmacy's licence is checked before it goes live" },
  { icon: Clock3, title: "Live stock", text: "Stock levels come straight from the pharmacy counter" },
  { icon: ShieldCheck, title: "Safe by design", text: "Prescription medicines are always checked by a pharmacist" },
];

/** `art` / `artAlt` are accepted for backwards compatibility and ignored. */
export function AuthShell({ title, subtitle, children, wide }: {
  title: string; subtitle?: string; art?: string; artAlt?: string; children: React.ReactNode; wide?: boolean;
}) {
  return (
    <div className="grid min-h-screen bg-[#050b14] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <aside className="relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col">
        <Aurora />
        <div className="grid-fade pointer-events-none absolute inset-0" />
        <div className="relative z-10"><Logo dark /></div>
        <div className="relative z-10 -mx-6 flex flex-1 items-center justify-center">
          <div className="aspect-square w-full max-w-[460px]"><NetworkGlobe dots={1100} /></div>
        </div>
        <div className="relative z-10">
          <p className="max-w-md font-display text-[26px] font-semibold leading-snug tracking-tight text-white">Know which pharmacy has your medicine before you leave home.</p>
          <ul className="mt-6 grid grid-cols-3 gap-3">
            {POINTS.map((p, i) => (
              <motion.li key={p.title} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.12 }}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur">
                <p.icon className="h-4 w-4 text-cyan-glow" /><p className="mt-2 text-sm font-semibold">{p.title}</p><p className="mt-1 text-xs leading-relaxed text-white/50">{p.text}</p>
              </motion.li>
            ))}
          </ul>
        </div>
      </aside>
      <main id="main" className="dot-bg relative flex items-center justify-center bg-ice-50 px-5 py-10 sm:px-10 lg:rounded-l-[2.5rem]">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0.7, 0.2, 1] }}
          className={wide ? "w-full max-w-2xl" : "w-full max-w-md"}>
          <div className="mb-8 lg:hidden"><Logo /></div>
          <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-7 shadow-[0_30px_80px_-40px_rgba(14,26,43,.45)] backdrop-blur sm:p-9">
            <h1 className="text-[28px] font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="mt-2 text-slate-500">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
