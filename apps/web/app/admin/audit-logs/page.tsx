"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DataTable, PageHeader, Pagination } from "@/components/ui/data";
import { Input } from "@/components/ui/form";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/utils";
import type { AuditLog, Page } from "@/types/api";

export default function AuditLogs() {
  const [action, setAction] = useState(""); const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["audit", action, page], queryFn: () => api<Page<AuditLog>>("/admin/audit-logs", { query: { action, page } }) });
  return (
    <>
      <PageHeader title="Audit logs" subtitle="Append-only record of authentication, approvals, inventory, reservation and admin actions." />
      <Input aria-label="Filter by action prefix" placeholder="Action prefix, e.g. pharmacy. or auth.login" className="mb-4 h-10 w-80" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} />
      <DataTable rows={q.data?.items} loading={q.isLoading} error={q.error} rowKey={(a) => a.id} columns={[
        { key: "t", header: "Time", cell: (a) => fmtDateTime(a.created_at) }, { key: "u", header: "Actor", cell: (a) => a.actor_id ? `#${a.actor_id}` : "System" },
        { key: "a", header: "Action", cell: (a) => <span className="font-mono text-xs">{a.action}</span> }, { key: "e", header: "Entity", cell: (a) => `${a.entity_type}${a.entity_id ? ` #${a.entity_id}` : ""}` },
        { key: "d", header: "Details", cell: (a) => <code className="text-xs">{a.details ? JSON.stringify(a.details).slice(0, 120) : ""}</code> }, { key: "ip", header: "IP", cell: (a) => a.ip_address || "" },
      ]} />
      {q.data && <Pagination page={page} pageSize={q.data.page_size} total={q.data.total} onChange={setPage} />}
    </>
  );
}
