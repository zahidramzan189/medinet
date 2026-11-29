"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Store } from "lucide-react";
import { EmptyState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";
import type { Delivery } from "@/types/api";

export function DeliveryList({ history }: { history?: boolean }) {
  const q = useQuery({ queryKey: ["deliveries", !!history], queryFn: () => api<Delivery[]>("/deliveries/mine", { query: { history } }), refetchInterval: history ? false : 30_000 });
  if (q.isLoading) return <Skeleton className="h-60" />;
  if (!q.data?.length) return <div className="card"><EmptyState art="box" title={history ? "No completed deliveries yet" : "No active deliveries"} body={history ? undefined : "New assignments appear here and in notifications."} /></div>;
  return (
    <ul className="space-y-3">{q.data.map((d) => (
      <li key={d.id}><Link href={`/delivery/deliveries/${d.id}`} className="card block p-4 transition hover:-translate-y-0.5 hover:shadow-lift">
        <div className="flex items-center justify-between"><span className="font-mono font-bold">{d.reservation_code}</span><StatusBadge status={d.status} /></div>
        <p className="mt-2 flex gap-2 text-sm"><Store className="h-4 w-4 shrink-0 text-electric" />{d.pharmacy_name} — {d.pharmacy_address}</p>
        <p className="mt-1 flex gap-2 text-sm"><MapPin className="h-4 w-4 shrink-0 text-cyan-600" />{d.customer_name}: {d.dropoff_address}</p>
        <p className="mt-2 text-xs text-navy-900/50">Assigned {fmtDateTime(d.created_at)}{d.delivered_at ? ` · delivered ${fmtDateTime(d.delivered_at)}` : ""}</p>
      </Link></li>
    ))}</ul>
  );
}
