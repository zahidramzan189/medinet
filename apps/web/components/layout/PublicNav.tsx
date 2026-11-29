"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { ROLE_HOME, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

const LINKS = [["/search", "Find medicine"], ["/how-it-works", "How it works"], ["/about", "About"], ["/faq", "FAQ"], ["/contact", "Contact"]];

/** Floating glass navigation. `dark` = sits on a dark hero (light text until scrolled). */
export function PublicNav({ dark = true }: { dark?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user } = useAuth();
  const path = usePathname();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [path]);
  const light = dark && !scrolled;

  return (
    <>
      <div className="h-[84px]" aria-hidden />
      <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
        <nav className={cn("mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-4 transition-all duration-500 sm:px-5",
          scrolled ? "h-14 border border-white/10 bg-navy-950/75 shadow-[0_10px_40px_-12px_rgba(0,0,0,.5)] backdrop-blur-xl" : "h-16 border border-transparent")}>
          <Logo dark={light || scrolled} />
          <div className="hidden items-center gap-1 lg:flex">
            {LINKS.map(([h, l]) => (
              <Link key={h} href={h} className={cn("relative rounded-lg px-3.5 py-2 text-sm font-medium transition-colors",
                light || scrolled ? "text-white/70 hover:text-white" : "text-navy-900/70 hover:text-navy-900", path === h && "text-white")}>
                {path === h && <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-lg bg-white/10" />}{l}
              </Link>
            ))}
          </div>
          <div className="hidden items-center gap-2 lg:flex">
            {user ? (
              <Link href={ROLE_HOME[user.role]} className="btn-shine btn-glow inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-b from-[#16b37b] to-electric px-4 text-sm font-semibold text-white">Open dashboard<ArrowRight className="h-4 w-4" /></Link>
            ) : (<>
              <Link href="/login" className={cn("rounded-lg px-3.5 py-2 text-sm font-semibold", light || scrolled ? "text-white/80 hover:text-white" : "text-navy-900/80")}>Sign in</Link>
              <Link href="/register" className="btn-shine btn-glow inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-b from-[#16b37b] to-electric px-4 text-sm font-semibold text-white">Get started<ArrowRight className="h-4 w-4" /></Link>
            </>)}
          </div>
          <button className={cn("rounded-lg p-2 lg:hidden", light || scrolled ? "text-white" : "text-navy-900")} onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
            {open ? <X /> : <Menu />}
          </button>
        </nav>
        <AnimatePresence>
          {open && (
            <motion.div initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8 }}
              className="mx-auto mt-2 max-w-7xl rounded-2xl border border-white/10 bg-navy-950/95 p-3 shadow-2xl backdrop-blur-xl lg:hidden">
              {LINKS.map(([h, l]) => <Link key={h} href={h} className="block rounded-xl px-4 py-3 font-medium text-white/80 hover:bg-white/5 hover:text-white">{l}</Link>)}
              <div className="mt-2 grid grid-cols-2 gap-2 p-1">
                <Link href="/login" className="rounded-xl border border-white/15 py-2.5 text-center font-semibold text-white">Sign in</Link>
                <Link href="/register" className="rounded-xl bg-electric py-2.5 text-center font-semibold text-white">Register</Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </>
  );
}
