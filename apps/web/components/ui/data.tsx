"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, Skeleton } from "./feedback";
import { CountUp, Spotlight } from "@/components/fx";

export function Card({ className, children, title, action }: { className?: string; children: React.ReactNode; title?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className={cn("card p-5", className)}>
      {(title || action) && <header className="mb-4 flex items-center justify-between gap-3"><h2 className="text-base font-semibold">{title}</h2>{action}</header>}
      {children}
    </section>
  );
}

export function StatCard({ label, value, icon: Icon, tone = "blue", hint, loading }: { label: string; value: React.ReactNode; icon: React.ElementType; tone?: "blue" | "cyan" | "green" | "amber" | "red" | "navy"; hint?: string; loading?: boolean }) {
  const t = {
    blue: ["from-emerald-400 to-electric", "text-electric-600", "rgba(14,138,95,.18)"], cyan: ["from-sky-400 to-info", "text-info", "rgba(31,95,214,.16)"],
    green: ["from-emerald-300 to-emerald-600", "text-emerald-700", "rgba(16,185,129,.18)"], amber: ["from-amber-300 to-orange-500", "text-amber-700", "rgba(245,158,11,.2)"],
    red: ["from-rose-400 to-red-600", "text-red-700", "rgba(239,68,68,.18)"], navy: ["from-slate-500 to-navy-900", "text-navy-900", "rgba(14,26,43,.14)"],
  }[tone];
  const numeric = typeof value === "number";
  return (
    <Spotlight className="card group overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-60 blur-2xl transition-opacity group-hover:opacity-100" style={{ background: t[2] }} />
      <div className="relative flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={cn("grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br text-white shadow-md transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-110", t[0])}><Icon className="h-[18px] w-[18px]" /></span>
      </div>
      {loading ? <Skeleton className="relative mt-3 h-8 w-24" /> : (
        <p className="num relative mt-2 font-display text-[30px] font-semibold leading-none tracking-tight">{numeric ? <CountUp value={value as number} duration={1.1} /> : value}</p>
      )}
      {hint && <p className={cn("relative mt-2 text-xs", t[1])}>{hint}</p>}
    </Spotlight>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><h1 className="text-2xl font-semibold sm:text-[28px]">{title}</h1>{subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500">{subtitle}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export interface Column<T> { key: string; header: string; cell: (row: T) => React.ReactNode; className?: string }

export function DataTable<T>({ columns, rows, loading, error, retry, empty, rowKey, onRowClick }: {
  columns: Column<T>[]; rows?: T[]; loading?: boolean; error?: unknown; retry?: () => void;
  empty?: { title: string; body?: string; action?: React.ReactNode }; rowKey: (r: T) => string | number; onRowClick?: (r: T) => void;
}) {
  if (error) return <ErrorState error={error} retry={retry} />;
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <table className="table-base">
        <thead><tr>{columns.map((c) => <th key={c.key} scope="col" className={c.className}>{c.header}</th>)}</tr></thead>
        <tbody>
          {loading && Array.from({ length: 5 }).map((_, i) => <tr key={i}>{columns.map((c) => <td key={c.key}><Skeleton className="h-4 w-full" /></td>)}</tr>)}
          {!loading && rows?.map((r) => (
            <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? "cursor-pointer" : undefined}>
              {columns.map((c) => <td key={c.key} className={c.className}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!loading && rows && rows.length === 0 && <EmptyState title={empty?.title || "Nothing here yet"} body={empty?.body} action={empty?.action} />}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav className="mt-4 flex items-center justify-between text-sm text-navy-900/60" aria-label="Pagination">
      <span>Page {page} of {pages} · {total} total</span>
      <div className="flex gap-2">
        <button disabled={page <= 1} onClick={() => onChange(page - 1)} className="rounded-lg border border-navy-900/10 p-2 disabled:opacity-40" aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
        <button disabled={page >= pages} onClick={() => onChange(page + 1)} className="rounded-lg border border-navy-900/10 p-2 disabled:opacity-40" aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </nav>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: string; count?: number }[] }) {
  return (
    <div role="tablist" className="mb-4 inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1">
      {tabs.map((t) => (
        <button key={t.value} role="tab" aria-selected={value === t.value} onClick={() => onChange(t.value)}
          className={cn("rounded-lg px-3.5 py-1.5 text-sm font-medium transition", value === t.value ? "bg-electric-100 text-electric-600" : "text-slate-500 hover:text-navy-900")}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 opacity-60">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
