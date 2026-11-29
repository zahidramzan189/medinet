"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, PageHeader, Pagination } from "@/components/ui/data";
import { Select } from "@/components/ui/form";
import { api } from "@/lib/api";
import { fmtDateTime, titleCase } from "@/lib/utils";
import type { Page, StockTransaction } from "@/types/api";
import { downloadCsv } from "../usePharmacy";

const REASONS = ["initial_stock", "purchase_received", "sale", "reservation_collected", "manual_adjustment", "damaged", "expired_removal", "customer_return"];

export default function Transactions() {
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["tx", reason, page], queryFn: () => api<Page<StockTransaction>>("/inventory/transactions", { query: { reason, page } }) });
  return (
    <>
      <PageHeader title="Stock transaction history" subtitle="Append-only ledger of every quantity change, with who made it and why." actions={<>
        <Select aria-label="Reason" placeholder="All reasons" value={reason} onChange={(e) => { setReason(e.target.value); setPage(1); }} options={REASONS.map((r) => ({ value: r, label: titleCase(r) }))} className="h-10" />
        <Button variant="secondary" onClick={() => downloadCsv("stock-transactions.csv", (q.data?.items || []).map((t) => ({ time: t.created_at, medicine: t.medicine_name, reason: t.reason, previous: t.previous_quantity, new: t.new_quantity, change: t.change, user: t.user_name, note: t.note })))}><Download className="h-4 w-4" />CSV</Button>
      </>} />
      <DataTable rows={q.data?.items} loading={q.isLoading} error={q.error} rowKey={(t) => t.id} empty={{ title: "No transactions" }} columns={[
        { key: "t", header: "Time", cell: (t) => fmtDateTime(t.created_at) },
        { key: "m", header: "Medicine", cell: (t) => t.medicine_name },
        { key: "r", header: "Reason", cell: (t) => titleCase(t.reason) },
        { key: "p", header: "Previous", cell: (t) => t.previous_quantity },
        { key: "n", header: "New", cell: (t) => t.new_quantity },
        { key: "c", header: "Change", cell: (t) => <strong className={t.change > 0 ? "text-success" : "text-danger"}>{t.change > 0 ? "+" : ""}{t.change}</strong> },
        { key: "u", header: "User", cell: (t) => t.user_name },
        { key: "ref", header: "Ref", cell: (t) => t.reservation_id ? `Res #${t.reservation_id}` : t.note || "" },
      ]} />
      {q.data && <Pagination page={page} pageSize={q.data.page_size} total={q.data.total} onChange={setPage} />}
    </>
  );
}
