"use client";
import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigation } from "lucide-react";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { ErrorState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";
import type { Delivery } from "@/types/api";

export default function DeliveryDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useQuery({ queryKey: ["delivery", id], queryFn: () => api<Delivery>(`/deliveries/${id}`) });
  if (q.error) return <ErrorState error={q.error} />;
  if (!q.data) return <Skeleton className="h-80" />;
  const d = q.data;
  const open = !["delivered", "failed"].includes(d.status);
  const maps = (a: string) => `https://www.openstreetmap.org/search?query=${encodeURIComponent(a)}`;
  return (
    <>
      <PageHeader title={`Delivery ${d.reservation_code}`} actions={<><StatusBadge status={d.status} />{open && <LinkButton href={`/delivery/deliveries/${d.id}/status`}>Update status</LinkButton>}</>} />
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="1 · Pick up"><p className="font-semibold">{d.pharmacy_name}</p><p className="text-sm text-navy-900/60">{d.pharmacy_address}</p>
          <a className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-electric" href={maps(d.pharmacy_address || "")} target="_blank" rel="noopener noreferrer"><Navigation className="h-4 w-4" />Open in map</a></Card>
        <Card title="2 · Drop off"><p className="font-semibold">{d.customer_name}</p><p className="text-sm text-navy-900/60">{d.dropoff_address}</p>
          <a className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-electric" href={maps(d.dropoff_address)} target="_blank" rel="noopener noreferrer"><Navigation className="h-4 w-4" />Open in map</a></Card>
        <Card title="Timeline" className="md:col-span-2"><dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-navy-900/50">Assigned</dt><dd>{fmtDateTime(d.created_at)}</dd></div><div><dt className="text-navy-900/50">Picked up</dt><dd>{fmtDateTime(d.picked_up_at)}</dd></div>
          <div><dt className="text-navy-900/50">Delivered</dt><dd>{fmtDateTime(d.delivered_at)}</dd></div></dl>
          {d.notes && <p className="mt-4 rounded-xl bg-ice-50 p-3 text-sm">Notes: {d.notes}</p>}{d.failure_reason && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">Failure: {d.failure_reason}</p>}</Card>
      </div>
    </>
  );
}
