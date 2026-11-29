"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarsChart } from "@/components/charts/Charts";
import { Card, PageHeader, Pagination, Tabs } from "@/components/ui/data";
import { Skeleton } from "@/components/ui/feedback";
import { ReservationRow } from "@/features/reservations/components";
import { api } from "@/lib/api";
import { titleCase } from "@/lib/utils";
import type { Page, Reservation } from "@/types/api";

export default function ReservationMonitor() {
  const [status, setStatus] = useState(""); const [page, setPage] = useState(1);
  const summary = useQuery({ queryKey: ["res-summary"], queryFn: () => api<Record<string, number>>("/admin/reservations/summary") });
  const q = useQuery({ queryKey: ["admin-res", status, page], queryFn: () => api<Page<Reservation>>("/admin/reservations", { query: { status, page } }) });
  return (
    <>
      <PageHeader title="Reservation monitoring" subtitle="Administrators observe; pharmacists process." />
      <Card className="mb-6" title="By status">{summary.data ? <BarsChart data={Object.entries(summary.data).map(([k, v]) => ({ s: titleCase(k), n: v }))} x="s" series={[{ key: "n", label: "Reservations" }]} height={220} /> : <Skeleton className="h-52" />}</Card>
      <Tabs value={status} onChange={(s) => { setStatus(s); setPage(1); }} tabs={[{ value: "", label: "All" }, ...["pending", "confirmed", "ready_for_collection", "collected", "rejected", "cancelled", "expired"].map((s) => ({ value: s, label: titleCase(s) }))]} />
      {q.isLoading ? <Skeleton className="h-64" /> : <div className="space-y-3">{q.data?.items.map((r) => <ReservationRow key={r.id} r={r} href={`/admin/reservations?status=${r.status}`} />)}</div>}
      {q.data && <Pagination page={page} pageSize={q.data.page_size} total={q.data.total} onChange={setPage} />}
    </>
  );
}
