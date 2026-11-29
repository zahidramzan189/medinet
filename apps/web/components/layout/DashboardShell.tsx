"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, ChevronRight, Command, LogOut, MailWarning, Menu, Search, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Spinner } from "@/components/ui/feedback";
import { api } from "@/lib/api";
import { ROLE_HOME, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/api";
import { CommandPalette } from "./CommandPalette";
import { NAV } from "./nav-config";

const NOTIF_PATH: Record<Role, string> = { customer: "/customer/notifications", pharmacist: "/pharmacy/notifications", admin: "/admin/notifications", delivery: "/delivery", analyst: "/analyst" };
const ROLE_LABEL: Record<Role, string> = { customer: "Customer", pharmacist: "Pharmacy", admin: "Administrator", delivery: "Delivery partner", analyst: "Analyst" };
const SEARCH_BASE: Partial<Record<Role, string>> = { customer: "/customer/search/results" };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Client-side guard for UX. Authorization is enforced by the API on every request. */
export function DashboardShell({ role, children }: { role: Role; children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (user.role !== role) router.replace(ROLE_HOME[user.role]);
  }, [user, loading, role, router, path]);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);

  const unread = useQuery({ queryKey: ["unread"], queryFn: () => api<{ count: number }>("/notifications/unread-count"), enabled: !!user && user.role === role, refetchInterval: 60_000 });

  if (loading || !user || user.role !== role) return (
    <div className="grid min-h-screen place-items-center bg-[#050b14]">
      <div className="flex flex-col items-center gap-4 text-white/60"><span className="relative grid h-14 w-14 place-items-center"><span className="ping-soft absolute inset-0 rounded-2xl bg-electric/40" /><Logo dark href="#" className="pointer-events-none [&>span]:hidden" /></span><Spinner label="Checking your session" /></div>
    </div>
  );

  const groups = NAV[role];
  const allItems = groups.flatMap((g) => g.items);
  const current = [...allItems].sort((a, b) => b.href.length - a.href.length).find((it) => path === it.href || path.startsWith(it.href + "/"));
  const isActive = (href: string) => current?.href === href;

  const sidebar = (
    <aside className="relative flex h-full w-[272px] flex-col overflow-hidden bg-[#07111d] text-white">
      <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-electric/25 blur-[80px]" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 h-72 w-72 rounded-full bg-sky-500/10 blur-[90px]" />
      <div className="relative flex items-center justify-between px-5 pb-4 pt-5"><Logo dark href={ROLE_HOME[role]} /><button className="rounded-lg p-1 text-white/60 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button></div>
      <button onClick={() => setPalette(true)} className="relative mx-4 mb-4 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white/50 transition hover:border-white/20 hover:text-white/80">
        <Search className="h-4 w-4" /><span className="flex-1 text-left">Quick search</span><kbd className="inline-flex items-center gap-0.5 rounded border border-white/10 px-1.5 text-[10px]"><Command className="h-2.5 w-2.5" />K</kbd>
      </button>
      <nav className="relative flex-1 space-y-5 overflow-y-auto px-3 pb-6" aria-label="Main">
        {groups.map((g, i) => (
          <div key={i}>
            {g.title && <p className="mb-1.5 px-3 text-[11px] font-medium text-white/35">{g.title}</p>}
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const on = isActive(it.href);
                return (
                  <li key={it.href}>
                    <Link href={it.href} aria-current={on ? "page" : undefined}
                      className={cn("group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors", on ? "text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white")}>
                      {on && <motion.span layoutId={`active-${role}`} transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        className="absolute inset-0 -z-0 rounded-xl border border-cyan-glow/20 bg-gradient-to-r from-electric/30 to-electric/5 shadow-[0_0_24px_-6px_rgba(19,160,110,.7)]" />}
                      {on && <motion.span layoutId={`rail-${role}`} className="absolute -left-3 top-2 bottom-2 w-[3px] rounded-r bg-cyan-glow shadow-[0_0_10px_rgba(91,214,164,.9)]" />}
                      <it.icon className={cn("relative h-[18px] w-[18px] transition", on ? "text-cyan-glow" : "text-white/40 group-hover:text-white/80")} />
                      <span className="relative">{it.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="relative m-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-cyan-glow to-electric text-sm font-bold text-navy-950">{user.full_name[0]?.toUpperCase()}</div>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{user.full_name}</p><p className="truncate text-xs text-white/45">{ROLE_LABEL[role]}</p></div>
          <button onClick={logout} className="rounded-lg p-2 text-white/50 transition hover:bg-white/10 hover:text-white" aria-label="Sign out" title="Sign out"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex min-h-screen bg-ice-50">
      <div className="sticky top-0 hidden h-screen lg:block">{sidebar}</div>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-40 flex lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="h-full shadow-2xl" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>{sidebar}</motion.div>
            <button className="flex-1 bg-navy-950/50 backdrop-blur-sm" aria-label="Close menu" onClick={() => setOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="dot-bg flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-white/75 px-4 backdrop-blur-xl sm:px-6">
          <button className="rounded-lg p-1.5 text-slate-600 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
            <Link href={ROLE_HOME[role]} className="hidden text-slate-400 hover:text-navy-900 sm:inline">{ROLE_LABEL[role]}</Link>
            <ChevronRight className="hidden h-4 w-4 text-slate-300 sm:inline" />
            <span className="truncate font-medium text-navy-900">{current?.label ?? "Dashboard"}</span>
          </nav>
          <div className="flex-1" />
          <button onClick={() => setPalette(true)} className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-400 shadow-sm transition hover:border-slate-300 hover:text-slate-600 md:flex">
            <Search className="h-4 w-4" />Search…<kbd className="ml-6 rounded border border-slate-200 px-1.5 text-[10px]">Ctrl K</kbd>
          </button>
          <Link href={NOTIF_PATH[role]} className="relative rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-navy-900" aria-label={`Notifications (${unread.data?.count ?? 0} unread)`}>
            <Bell className="h-5 w-5" />
            {!!unread.data?.count && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white"><span className="ping-soft absolute inset-0 rounded-full bg-danger" /><span className="relative">{unread.data.count}</span></span>}
          </Link>
          <div className="hidden text-right sm:block"><p className="text-sm font-medium leading-tight">{user.full_name}</p><p className="text-xs leading-tight text-slate-500">{greeting()}</p></div>
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-cyan-glow to-electric text-sm font-bold text-navy-950">{user.full_name[0]?.toUpperCase()}</div>
        </header>
        {!user.email_verified && (
          <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 px-5 py-2.5 text-sm text-amber-900"><MailWarning className="h-4 w-4" />
            Verify your email to unlock {role === "pharmacist" ? "pharmacy approval" : "reservations"}. <Link href="/verify-email" className="font-semibold underline underline-offset-2">Resend verification email</Link></div>
        )}
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-8">
          <motion.div key={path} initial={{ opacity: 0, y: 10, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}>
            {children}
          </motion.div>
        </main>
      </div>
      <CommandPalette open={palette} onClose={() => setPalette(false)} groups={groups} searchBase={SEARCH_BASE[role]} />
    </div>
  );
}
