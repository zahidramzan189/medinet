"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, PageHeader } from "@/components/ui/data";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";

type H = { id: number; query: string; results_count: number; created_at: string };

export default function History() {
  const toast = useToast();
  const q = useQuery({ queryKey: ["history-full"], queryFn: () => api<H[]>("/users/me/search-history", { query: { limit: 200 } }) });
  return (
    <>
      <PageHeader title="Search history" subtitle="Only you can see this. Aggregated, anonymous counts help forecast demand." actions={
        <Button variant="secondary" onClick={async () => { try { await api("/users/me/search-history", { method: "DELETE" }); q.refetch(); toast.success("History cleared"); } catch (e) { toast.error(e); } }}><Trash2 className="h-4 w-4" />Clear history</Button>} />
      <DataTable rows={q.data} loading={q.isLoading} error={q.error} rowKey={(r) => r.id} empty={{ title: "No searches yet" }} columns={[
        { key: "q", header: "Search", cell: (r) => <Link className="font-medium text-electric hover:underline" href={`/customer/search/results?q=${encodeURIComponent(r.query)}`}>{r.query}</Link> },
        { key: "n", header: "Results", cell: (r) => r.results_count },
        { key: "t", header: "When", cell: (r) => fmtDateTime(r.created_at) },
      ]} />
    </>
  );
}
