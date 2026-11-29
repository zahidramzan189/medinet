"use client";
import Link from "next/link";
import { Check, Circle } from "lucide-react";
import { StatusBadge } from "@/components/ui/feedback";
import { cn, fmtDateTime, pkr, titleCase } from "@/lib/utils";
import type { Reservation } from "@/types/api";

const FLOW = ["pending", "confirmed", "ready_for_collection", "collected"];

export function ReservationProgress({ r }: { r: Reservation }) {
  const terminalOff = ["rejected", "cancelled", "expired"].includes(r.status);
  const idx = FLOW.indexOf(r.status);
  return (
    <ol className="flex items-center gap-2" aria-label="Reservation progress">
      {FLOW.map((s, i) => {
        const done = !terminalOff && i <= idx;
        return (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full", done ? "bg-brand-gradient text-white" : "bg-navy-900/5 text-navy-900/30")}>
              {done ? <Check className="h-4 w-4" /> : <Circle className="h-3 w-3" />}
            </span>
            <span className={cn("hidden text-xs font-medium sm:block", done ? "text-navy-900" : "text-navy-900/40")}>{titleCase(s === "ready_for_collection" ? "ready" : s)}</span>
            {i < FLOW.length - 1 && <span className={cn("h-0.5 flex-1 rounded", done && i < idx ? "bg-electric" : "bg-navy-900/10")} />}
          </li>
        );
      })}
    </ol>
  );
}

export function Timeline({ r }: { r: Reservation }) {
  return (
    <ol className="relative space-y-5 border-l-2 border-electric/20 pl-6">
      {r.events.map((e, i) => (
        <li key={i} className="relative">
          <span className="absolute -left-[31px] top-1 h-4 w-4 rounded-full border-4 border-white bg-electric" />
          <p className="text-sm font-semibold">{titleCase(e.to_status)}</p>
          <p className="text-xs text-navy-900/50">{fmtDateTime(e.created_at)}</p>
          {e.note && <p className="mt-1 text-sm text-navy-900/70">{e.note}</p>}
        </li>
      ))}
    </ol>
  );
}

export function ReservationRow({ r, href }: { r: Reservation; href: string }) {
  return (
    <Link href={href} className="card flex flex-col gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-lift sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2"><span className="font-mono text-sm font-bold">{r.code}</span><StatusBadge status={r.status} /></div>
        <p className="mt-1 truncate text-sm text-navy-900/70">{r.items.map((i) => `${i.medicine_name} × ${i.quantity}`).join(", ")}</p>
        <p className="text-xs text-navy-900/50">{r.pharmacy.name} · {fmtDateTime(r.created_at)}{r.customer_name ? ` · ${r.customer_name}` : ""}</p>
      </div>
      <p className="font-display text-lg font-bold">{pkr(r.total_amount)}</p>
    </Link>
  );
}
