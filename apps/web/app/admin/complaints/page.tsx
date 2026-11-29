"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DataTable, PageHeader, Tabs } from "@/components/ui/data";
import { StatusBadge } from "@/components/ui/feedback";
import { Select, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";
import type { Complaint } from "@/types/api";

export default function Complaints() {
  const toast = useToast();
  const [status, setStatus] = useState("open");
  const [sel, setSel] = useState<Complaint | null>(null);
  const [resp, setResp] = useState(""); const [next, setNext] = useState("in_progress");
  const q = useQuery({ queryKey: ["complaints", status], queryFn: () => api<Complaint[]>("/admin/complaints", { query: { status } }) });
  return (
    <>
      <PageHeader title="Complaints & feedback" />
      <Tabs value={status} onChange={setStatus} tabs={[{ value: "open", label: "Open" }, { value: "in_progress", label: "In progress" }, { value: "resolved", label: "Resolved" }, { value: "closed", label: "Closed" }, { value: "", label: "All" }]} />
      <DataTable rows={q.data} loading={q.isLoading} rowKey={(c) => c.id} onRowClick={(c) => { setSel(c); setResp(c.admin_response || ""); setNext(c.status === "open" ? "in_progress" : c.status); }} empty={{ title: "Nothing here" }} columns={[
        { key: "s", header: "Subject", cell: (c) => <strong>{c.subject}</strong> }, { key: "c", header: "Category", cell: (c) => c.category },
        { key: "u", header: "User", cell: (c) => `#${c.user_id}` }, { key: "t", header: "Received", cell: (c) => fmtDateTime(c.created_at) }, { key: "st", header: "Status", cell: (c) => <StatusBadge status={c.status} /> },
      ]} />
      <Modal wide open={!!sel} onClose={() => setSel(null)} title={sel?.subject || ""}>
        {sel && <div className="space-y-4">
          <p className="whitespace-pre-wrap rounded-xl bg-ice-50 p-4 text-sm">{sel.message}</p>
          {sel.reservation_id && <p className="text-sm">Reservation #{sel.reservation_id}</p>}
          <Textarea label="Response to user" value={resp} onChange={(e) => setResp(e.target.value)} />
          <Select label="Status" value={next} onChange={(e) => setNext(e.target.value)} options={["open", "in_progress", "resolved", "closed"].map((s) => ({ value: s, label: s.replace("_", " ") }))} />
          <Button onClick={async () => { try { await api(`/admin/complaints/${sel.id}`, { method: "PATCH", body: { status: next, admin_response: resp || null } }); toast.success("Updated — user notified"); setSel(null); q.refetch(); } catch (e) { toast.error(e); } }}>Save & notify</Button>
        </div>}
      </Modal>
    </>
  );
}
