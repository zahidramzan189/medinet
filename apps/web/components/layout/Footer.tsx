import Link from "next/link";
import { Logo } from "@/components/brand/Logo";

const COLS: [string, [string, string][]][] = [
  ["Platform", [["/search", "Search medicines"], ["/customer/pharmacies", "Nearby pharmacies"], ["/how-it-works", "How it works"], ["/faq", "FAQ"]]],
  ["Pharmacies", [["/register/pharmacy", "List your pharmacy"], ["/login", "Pharmacy sign in"], ["/faq", "Verification FAQ"]]],
  ["Company", [["/about", "About MediNet"], ["/contact", "Contact"], ["/privacy", "Privacy policy"], ["/terms", "Terms & conditions"]]],
];

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-[#050b14] text-white/60">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-glow/40 to-transparent" />
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:grid-cols-5">
        <div className="md:col-span-2">
          <Logo dark />
          <p className="mt-5 max-w-sm text-sm leading-relaxed">Real-time medicine availability from licence-verified pharmacies. MediNet does not provide medical advice — always consult a qualified doctor or pharmacist.</p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-red-400/20 bg-red-400/10 px-3 py-1.5 text-sm text-red-200">Medical emergency? Call <strong className="text-white">1122</strong></p>
        </div>
        {COLS.map(([h, links]) => (
          <div key={h}>
            <h3 className="mb-4 text-sm font-semibold text-white">{h}</h3>
            <ul className="space-y-2.5 text-sm">{links.map(([href, l]) => <li key={href + l}><Link href={href} className="transition hover:text-cyan-glow">{l}</Link></li>)}</ul>
          </div>
        ))}
      </div>
      <div className="relative">
        <p aria-hidden className="pointer-events-none select-none text-center font-display text-[22vw] font-semibold leading-[0.8] tracking-[-0.06em] text-white/[0.03]">MediNet</p>
        <div className="absolute inset-x-0 bottom-0 border-t border-white/5 py-6 text-center text-xs">© {new Date().getFullYear()} MediNet. Built for Pakistan&apos;s pharmacy network.</div>
      </div>
    </footer>
  );
}
