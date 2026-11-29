"use client";
import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { LinkButton } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/data";
import { Badge, ErrorState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { ReservationProgress, Timeline } from "@/features/reservations/components";
import { api } from "@/lib/api";
import { fmtDateTime, pkr } from "@/lib/utils";
import type { Reservation } from "@/types/api";

export default function PharmacyReservation({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useQuery({ queryKey: ["reservation", id], queryFn: () => api<Reservation>(`/reservations/${id}`) });
  if (q.error) return <ErrorState error={q.error} />;
  if (!q.data) return <Skeleton className="h-96" />;
  const r = q.data;
  const open = ["pending", "confirmed", "ready_for_collection"].includes(r.status);
  return (
    <>
      <PageHeader title={`Reservation ${r.code}`} subtitle={`From ${r.customer_name} · ${fmtDateTime(r.created_at)}`} actions={open && <LinkButton href={`/pharmacy/reservations/${r.id}/process`}>Process reservation</LinkButton>} />
      <Card className="mb-6"><ReservationProgress r={r} /></Card>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card title="Items">
            <table className="table-base"><thead><tr><th>Medicine</th><th>Qty</th><th>Unit</th><th>Line total</th></tr></thead>
              <tbody>{r.items.map((i) => <tr key={i.id}><td>{i.medicine_name}</td><td>{i.quantity}</td><td>{pkr(i.unit_price)}</td><td>{pkr(i.quantity * i.unit_price)}</td></tr>)}</tbody></table>
            <p className="mt-3 text-right text-lg font-bold">{pkr(r.total_amount)}</p>
          </Card>
          {r.customer_note && <Card title="Customer note"><p className="text-sm">{r.customer_note}</p></Card>}
        </div>
        <div className="space-y-6">
          <Card title="Details">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt>Status</dt><dd><StatusBadge status={r.status} /></dd></div>
              <div className="flex justify-between"><dt>Fulfilment</dt><dd className="capitalize">{r.fulfilment}</dd></div>
              {r.delivery_address && <div><dt>Delivery address</dt><dd className="text-navy-900/70">{r.delivery_address}</dd></div>}
              <div className="flex justify-between"><dt>Prescription</dt><dd>{!r.requires_prescription ? "Not required" : r.prescription_verified_at ? <Badge tone="green">Verified</Badge> : r.prescription_uploaded ? <Badge tone="amber">Uploaded</Badge> : <Badge tone="red">Missing</Badge>}</dd></div>
              <div className="flex justify-between"><dt>Hold expires</dt><dd>{fmtDateTime(r.expires_at)}</dd></div>
            </dl>
          </Card>
          <Card title="Timeline"><Timeline r={r} /></Card>
        </div>
      </div>
    </>
  );
}
