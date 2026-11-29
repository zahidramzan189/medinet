"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { DataTable, Pagination } from "@/components/ui/data";
import { SampleBadge, StatusBadge } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { api } from "@/lib/api";
import { fmtDate } from "@/lib/utils";
import type { Page, Pharmacy } from "@/types/api";

export function PharmacyTable({ status }: { status?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(""); const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["admin-pharm", status, q, page], queryFn: () => api<Page<Pharmacy>>("/admin/pharmacies", { query: { status, q, page } }) });
  return (
    <>
      <Input aria-label="Search pharmacies" placeholder="Name, licence or city…" className="mb-4 h-10 w-72" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      <DataTable rows={list.data?.items} loading={list.isLoading} error={list.error} rowKey={(p) => p.id} onRowClick={(p) => router.push(`/admin/pharmacies/${p.id}`)} empty={{ title: "No pharmacies" }} columns={[
        { key: "n", header: "Pharmacy", cell: (p) => <span className="flex items-center gap-2 font-semibold">{p.name}{p.is_sample_data && <SampleBadge />}</span> },
        { key: "l", header: "Licence", cell: (p) => <span className="font-mono text-xs">{p.license_number}</span> },
        { key: "c", header: "City", cell: (p) => p.city },
        { key: "ph", header: "Pharmacist", cell: (p) => p.pharmacist_in_charge },
        { key: "s", header: "Status", cell: (p) => <StatusBadge status={p.status} /> },
        { key: "v", header: "Verified", cell: (p) => fmtDate(p.verified_at) },
      ]} />
      {list.data && <Pagination page={page} pageSize={list.data.page_size} total={list.data.total} onChange={setPage} />}
    </>
  );
}
