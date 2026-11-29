"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ScanSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, PageHeader, Tabs } from "@/components/ui/data";
import { Badge, StatusBadge } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { fmtDateTime, titleCase } from "@/lib/utils";
import type { Anomaly } from "@/types/api";

export default function Anomalies() {
  const toast = useToast();
  const [status, setStatus] = useState<"open" | "dismissed" | "confirmed">("open");
  const [busy, setBusy] = useState(false);
  const [rev, setRev] = useState<{ a: Anomaly; s: "dismissed" | "confirmed" } | null>(null);
  const q = useQuery({ queryKey: ["anomalies", status], queryFn: () => api<Anomaly[]>("/ai/anomalies", { query: { review_status: status } }) });
  const names = useQuery({ queryKey: ["ph-names"], queryFn: () => api<Record<string, string>>("/ai/anomalies/pharmacy-names") });
  const scan = async () => { setBusy(true); try { const r = await api<{ new_flags: number }>("/ai/anomalies/scan", { method: "POST" }); toast.success(`${r.new_flags} new flag(s)`); q.refetch(); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  return (
    <>
      <PageHeader title="Inventory anomaly detection" subtitle="Rules plus an Isolation Forest flag unusual stock patterns for human review. A flag is not an accusation — many have innocent explanations." actions={<Button onClick={scan} loading={busy}><ScanSearch className="h-4 w-4" />Run scan</Button>} />
      <Tabs value={status} onChange={setStatus} tabs={[{ value: "open", label: "Open" }, { value: "confirmed", label: "Confirmed" }, { value: "dismissed", label: "Dismissed" }]} />
      <DataTable rows={q.data} loading={q.isLoading} error={q.error} rowKey={(a) => a.id} empty={{ title: "No flags", body: "Nothing needs review." }} columns={[
        { key: "p", header: "Pharmacy", cell: (a) => names.data?.[a.pharmacy_id] || `#${a.pharmacy_id}` },
        { key: "r", header: "Signal", cell: (a) => <Badge tone="amber">{titleCase(a.rule)}</Badge> },
        { key: "e", header: "Explanation", cell: (a) => <span className="text-sm">{a.explanation}</span> },
        { key: "s", header: "Score", cell: (a) => a.score.toFixed(2) },
        { key: "t", header: "Flagged", cell: (a) => fmtDateTime(a.created_at) },
        { key: "st", header: "Review", cell: (a) => <StatusBadge status={a.review_status} /> },
        { key: "x", header: "", cell: (a) => a.review_status === "open" && <span className="flex gap-3 text-sm"><button className="font-semibold text-navy-900/60" onClick={() => setRev({ a, s: "dismissed" })}>Dismiss</button><button className="font-semibold text-danger" onClick={() => setRev({ a, s: "confirmed" })}>Escalate</button></span> },
      ]} />
      <ConfirmDialog open={!!rev} onClose={() => setRev(null)} title={rev?.s === "confirmed" ? "Escalate this flag?" : "Dismiss this flag?"} body="Record what you found. This is kept in the audit log." withNote="required"
        onConfirm={async (note) => { try { await api(`/ai/anomalies/${rev!.a.id}/review`, { method: "POST", body: { review_status: rev!.s, review_note: note } }); setRev(null); q.refetch(); } catch (e) { toast.error(e); } }} />
    </>
  );
}
