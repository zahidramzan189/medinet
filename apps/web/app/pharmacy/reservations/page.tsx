"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, Pagination, Tabs } from "@/components/ui/data";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { ReservationRow } from "@/features/reservations/components";
import { api } from "@/lib/api";
import type { Page, Reservation, ReservationStatus } from "@/types/api";

export default function Requests() {
  const [status, setStatus] = useState<ReservationStatus | "">("pending");
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["ph-res", status, page], queryFn: () => api<Page<Reservation>>("/reservations/pharmacy", { query: { status, page } }), refetchInterval: 30_000 });
  return (
    <>
      <PageHeader title="Reservation requests" subtitle="Confirm to hold stock; mark ready, then collected at hand-over. Auto-refreshes every 30 s." />
      <Tabs value={status} onChange={(s) => { setStatus(s); setPage(1); }} tabs={[{ value: "pending", label: "Pending" }, { value: "confirmed", label: "Confirmed" }, { value: "ready_for_collection", label: "Ready" }, { value: "collected", label: "Collected" }, { value: "", label: "All" }]} />
      {q.error ? <ErrorState error={q.error} retry={q.refetch} /> : q.isLoading ? <Skeleton className="h-64" /> : q.data!.items.length === 0 ? <div className="card"><EmptyState art="bell" title="No reservations here" /></div>
        : <div className="space-y-3">{q.data!.items.map((r) => <ReservationRow key={r.id} r={r} href={`/pharmacy/reservations/${r.id}`} />)}</div>}
      {q.data && <Pagination page={page} pageSize={q.data.page_size} total={q.data.total} onChange={setPage} />}
    </>
  );
}
