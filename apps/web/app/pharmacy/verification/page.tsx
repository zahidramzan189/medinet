"use client";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, DataTable, PageHeader } from "@/components/ui/data";
import { StatusBadge } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { fmtDate, titleCase } from "@/lib/utils";
import type { DocumentInfo } from "@/types/api";

const TYPES = ["drug_sale_license", "pharmacist_registration", "cnic", "ntn", "other"];

export default function Verification() {
  const toast = useToast();
  const [type, setType] = useState("drug_sale_license");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const docs = useQuery({ queryKey: ["my-docs"], queryFn: () => api<DocumentInfo[]>("/pharmacies/me/documents") });
  const upload = async (f: File) => {
    if (f.size > 10 * 1024 * 1024) { toast.error("File must be under 10 MB"); return; }
    const fd = new FormData(); fd.append("doc_type", type); fd.append("file", f);
    setBusy(true);
    try { await api("/pharmacies/me/documents", { method: "POST", body: fd }); toast.success("Uploaded for review"); docs.refetch(); } catch (e) { toast.error(e); } finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  return (
    <>
      <PageHeader title="Pharmacy verification" subtitle="Required: Drug Sale Licence and the pharmacist's Pharmacy Council registration. PDF, JPG or PNG up to 10 MB." />
      <Card className="mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="Document type" value={type} onChange={(e) => setType(e.target.value)} options={TYPES.map((t) => ({ value: t, label: titleCase(t) }))} />
          <input ref={input} type="file" accept="application/pdf,image/png,image/jpeg" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
          <Button onClick={() => input.current?.click()} loading={busy}><FileUp className="h-4 w-4" />Choose file & upload</Button>
        </div>
        <p className="mt-3 text-xs text-navy-900/50">Files are checked by content type, stored privately and only visible to your pharmacy and MediNet administrators.</p>
      </Card>
      <DataTable rows={docs.data} loading={docs.isLoading} error={docs.error} rowKey={(d) => d.id} empty={{ title: "No documents uploaded yet" }} columns={[
        { key: "t", header: "Type", cell: (d) => titleCase(d.doc_type) },
        { key: "n", header: "File", cell: (d) => d.original_name },
        { key: "s", header: "Size", cell: (d) => `${(d.size_bytes / 1024).toFixed(0)} KB` },
        { key: "u", header: "Uploaded", cell: (d) => fmtDate(d.created_at) },
        { key: "r", header: "Review", cell: (d) => <StatusBadge status={d.review_status} /> },
        { key: "note", header: "Note", cell: (d) => d.review_note || "" },
      ]} />
    </>
  );
}
