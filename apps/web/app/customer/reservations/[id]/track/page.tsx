"use client";
import { Cross3D } from "@/components/three/Cross3D";
import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, PageHeader } from "@/components/ui/data";
import { ErrorState, Skeleton, StatusBadge } from "@/components/ui/feedback";
import { PharmacyMap } from "@/components/map/PharmacyMap";
import { ReservationProgress, Timeline } from "@/features/reservations/components";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";
import type { Reservation } from "@/types/api";

const MESSAGE: Record<string, string> = {
  pending: "Waiting for the pharmacy to confirm your request.", confirmed: "Confirmed — your units are held.", ready_for_collection: "Ready! Show your code at the counter.",
  collected: "Collected. Thank you!", rejected: "The pharmacy couldn't fulfil this request.", cancelled: "This reservation was cancelled.", expired: "The hold window passed and stock was released.",
};

export default function Track({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useQuery({ queryKey: ["reservation", id], queryFn: () => api<Reservation>(`/reservations/${id}`), refetchInterval: 15_000 });
  if (q.error) return <ErrorState error={q.error} />;
  if (!q.data) return <Skeleton className="h-96" />;
  const r = q.data;
  return (
    <>
      <PageHeader title="Track reservation" subtitle={`${r.code} · auto-refreshes every 15 seconds`} />
      <div className="relative mb-6 overflow-hidden rounded-3xl bg-hero-navy p-8 sm:p-10 min-h-[220px] [&>:not([aria-hidden])]:relative [&>:not([aria-hidden])]:z-10 text-white">
        <div aria-hidden className="pointer-events-none absolute -top-4 right-8 hidden md:block"><Cross3D size={130} /></div>
        <div className="relative z-10 max-w-lg">
          <StatusBadge status={r.status} />
          <p className="mt-3 text-2xl font-bold">{MESSAGE[r.status]}</p>
          {r.expires_at && ["confirmed", "ready_for_collection", "pending"].includes(r.status) && <p className="mt-2 text-white/70">Hold expires {fmtDateTime(r.expires_at)}</p>}
          <p className="mt-6 font-mono text-4xl font-bold tracking-widest text-cyan-glow">{r.code}</p>
        </div>
      </div>
      <Card className="mb-6"><ReservationProgress r={r} /></Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Timeline"><Timeline r={r} /></Card>
        <Card title={r.pharmacy.name}><PharmacyMap pharmacies={[r.pharmacy]} height={380} /></Card>
      </div>
    </>
  );
}
