"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LinkButton } from "@/components/ui/button";
import { PageHeader, Pagination, Tabs } from "@/components/ui/data";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { ReservationRow } from "@/features/reservations/components";
import { api } from "@/lib/api";
import type { Page, Reservation } from "@/types/api";

type T = "active" | "all" | "collected" | "cancelled" | "expired";

export default function MyReservations() {
  const [tab, setTab] = useState<T>("active");
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["my-res", tab, page], queryFn: () => api<Page<Reservation>>("/reservations/mine", { query: { page, active: tab === "active" || undefined, status: ["collected", "cancelled", "expired"].includes(tab) ? tab : undefined } }) });
  return (
    <>
      <PageHeader title="My reservations" actions={<LinkButton href="/customer/search">New reservation</LinkButton>} />
      <Tabs value={tab} onChange={(t) => { setTab(t); setPage(1); }} tabs={[{ value: "active", label: "Active" }, { value: "all", label: "All" }, { value: "collected", label: "Collected" }, { value: "cancelled", label: "Cancelled" }, { value: "expired", label: "Expired" }]} />
      {q.error ? <ErrorState error={q.error} retry={q.refetch} /> : q.isLoading ? <Skeleton className="h-60" /> : q.data!.items.length === 0
        ? <div className="card"><EmptyState title="No reservations here" body="Search a medicine and reserve it at a nearby pharmacy." action={<LinkButton href="/customer/search">Search medicines</LinkButton>} /></div>
        : <div className="space-y-3">{q.data!.items.map((r) => <ReservationRow key={r.id} r={r} href={`/customer/reservations/${r.id}`} />)}</div>}
      {q.data && <Pagination page={page} pageSize={q.data.page_size} total={q.data.total} onChange={setPage} />}
    </>
  );
}
